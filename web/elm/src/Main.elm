port module Main exposing (Model, Msg, main)

import Browser
import Browser.Dom as Dom
import Explorer exposing (Origin(..), ResultState(..))
import Html exposing (Html)
import Json.Decode as D
import Json.Encode as E
import LineEditor
import Page exposing (Action(..))
import Protocol
import Task


port request : E.Value -> Cmd msg


port event : (D.Value -> msg) -> Sub msg


type Msg
    = Act Action
    | Incoming D.Value
    | Positioned


type alias Model =
    { document : Page.Document
    , explorer : Explorer.Model
    , line : LineEditor.Editor
    , columns : Int
    , runtime : Page.Runtime
    }


emptyLine : LineEditor.Editor
emptyLine =
    LineEditor.init { limit = 256, historyLimit = 20 }


main : Program D.Value Model Msg
main =
    Browser.element
        { init = init
        , view = view
        , update = update
        , subscriptions = always (event Incoming)
        }


init : D.Value -> ( Model, Cmd Msg )
init flags =
    case D.decodeValue Page.documentDecoder flags of
        Ok doc ->
            ( Model doc Explorer.initial emptyLine 38 Page.Starting, Cmd.none )

        Err problem ->
            ( Model Page.blank Explorer.initial emptyLine 38 (Page.Offline (D.errorToString problem)), Cmd.none )


view : Model -> Html Msg
view model =
    Html.map Act (Page.view model.document model.runtime model.explorer)


type Input
    = Ready String Int
    | Resize Int
    | Keys String
    | Paste String
    | NoTerminal String
    | Failed String
    | Answer Protocol.Reply


decodeInput : D.Decoder Input
decodeInput =
    D.field "tag" D.string
        |> D.andThen
            (\tag ->
                case tag of
                    "ready" ->
                        D.map2 Ready (D.field "anchor" D.string) columnsDecoder

                    "resize" ->
                        D.map Resize columnsDecoder

                    "terminalError" ->
                        D.map NoTerminal (D.field "reason" D.string)

                    "keys" ->
                        D.map Keys (D.field "data" D.string)

                    "paste" ->
                        D.map Paste (D.field "data" D.string)

                    "failed" ->
                        D.map Failed (D.field "reason" D.string)

                    "result" ->
                        D.map Answer Protocol.decoder

                    _ ->
                        D.fail "Unknown browser event"
            )


columnsDecoder : D.Decoder Int
columnsDecoder =
    D.field "columns" D.int
        |> D.andThen
            (\columns ->
                if columns > 5 then
                    D.succeed columns

                else
                    D.fail "No space for the prompt"
            )


update : Msg -> Model -> ( Model, Cmd Msg )
update msg model =
    let
        explorer : Explorer.Model
        explorer =
            model.explorer
    in
    case msg of
        Positioned ->
            ( { model | runtime = Page.Live }, Cmd.none )

        Act Reset ->
            reset model

        Act (Edit origin) ->
            launch origin { model | line = emptyLine }

        Act (Draft text) ->
            ( { model | explorer = { explorer | draft = Just text } }, Cmd.none )

        Act (Stdin text) ->
            ( { model | explorer = { explorer | stdin = text } }, Cmd.none )

        Incoming value ->
            case D.decodeValue decodeInput value of
                Err problem ->
                    fail (D.errorToString problem) model

                Ok (Failed reason) ->
                    fail reason model

                Ok (NoTerminal reason) ->
                    reset { model | runtime = Page.FieldsOnly reason }

                Ok (Resize columns) ->
                    redraw { model | columns = columns }

                Ok (Paste text) ->
                    redraw { model | line = LineEditor.paste text model.line }

                Ok (Keys chunk) ->
                    typeKeys chunk model

                Ok (Ready anchor columns) ->
                    if String.isEmpty anchor then
                        reset { model | runtime = Page.Live, columns = columns }

                    else
                        reset { model | runtime = Page.Positioning anchor, columns = columns }

                Ok (Answer reply) ->
                    if reply.id == explorer.id && Explorer.busy explorer.state then
                        redraw { model | explorer = Explorer.accept reply explorer }

                    else
                        ( model, Cmd.none )


typeKeys : String -> Model -> ( Model, Cmd Msg )
typeKeys chunk model =
    let
        ( line, submissions ) =
            LineEditor.feed chunk model.line

        next : Model
        next =
            { model | line = line }
    in
    case submissions of
        [] ->
            redraw next

        first :: rest ->
            List.foldl submit (launch (Prompt first) next) rest


submit : String -> ( Model, Cmd Msg ) -> ( Model, Cmd Msg )
submit command ( model, previous ) =
    let
        ( next, effect ) =
            launch (Prompt command) model
    in
    ( next, Cmd.batch [ previous, effect ] )



-- The browser can scroll to a static heading before the first result adds
-- rows above it. Measure the final layout on the next render, once per load.
-- Leave later edits and same-document history navigation alone.


restoreFragment : Page.Runtime -> Cmd Msg
restoreFragment runtime =
    case runtime of
        Page.Positioning anchor ->
            Dom.getElement anchor
                |> Task.andThen (\target -> Dom.setViewport 0 (max 0 (target.element.y - 22)))
                |> Task.attempt (always Positioned)

        _ ->
            Cmd.none


fail : String -> Model -> ( Model, Cmd Msg )
fail reason model =
    ( { model | runtime = Page.Offline reason }, Cmd.none )


reset : Model -> ( Model, Cmd Msg )
reset model =
    let
        explorer : Explorer.Model
        explorer =
            model.explorer
    in
    launch (Hex model.document.exampleHex) { model | line = emptyLine, explorer = { explorer | stdin = "" } }


launch : Origin -> Model -> ( Model, Cmd Msg )
launch origin model =
    let
        explorer : Explorer.Model
        explorer =
            Explorer.begin origin model.explorer

        next : Model
        next =
            { model | explorer = explorer }
    in
    case explorer.state of
        Running args ->
            ( next, request (Explorer.invoke args explorer) )

        _ ->
            redraw next


redraw : Model -> ( Model, Cmd Msg )
redraw model =
    let
        line : { text : String, cursor : Int }
        line =
            LineEditor.snapshot model.line

        prompt : String
        prompt =
            "pgp> "

        cell : { row : Int, column : Int }
        cell =
            LineEditor.position { columns = model.columns, prefix = String.length prompt } model.line
    in
    ( model
    , Cmd.batch
        [ restoreFragment model.runtime
        , request
            (E.object
                [ ( "tag", E.string "paint" )
                , ( "output", E.string (Explorer.output model.explorer.state) )
                , ( "text", E.string line.text )
                , ( "cursor", E.int line.cursor )
                , ( "prompt", E.string prompt )
                , ( "columns", E.int model.columns )
                , ( "row", E.int cell.row )
                , ( "column", E.int cell.column )
                ]
            )
        ]
    )
