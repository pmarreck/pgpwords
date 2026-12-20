port module Main exposing (Model, Msg, main)

import Browser
import Browser.Dom as Dom
import Explorer exposing (Origin(..), ResultState(..))
import Html exposing (Html)
import Json.Decode as D
import Json.Encode as E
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
    , runtime : Page.Runtime
    }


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
            ( Model doc Explorer.initial Page.Starting, Cmd.none )

        Err problem ->
            ( Model Page.blank Explorer.initial (Page.Offline (D.errorToString problem)), Cmd.none )


view : Model -> Html Msg
view model =
    Html.map Act (Page.view model.document model.runtime model.explorer)


type Input
    = Ready String
    | Failed String
    | Answer Protocol.Reply


decodeInput : D.Decoder Input
decodeInput =
    D.field "tag" D.string
        |> D.andThen
            (\tag ->
                case tag of
                    "ready" ->
                        D.map Ready (D.field "anchor" D.string)

                    "failed" ->
                        D.map Failed (D.field "reason" D.string)

                    "result" ->
                        D.map Answer Protocol.decoder

                    _ ->
                        D.fail "Unknown browser event"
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
            launch origin model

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

                Ok (Ready anchor) ->
                    if String.isEmpty anchor then
                        reset { model | runtime = Page.Live }

                    else
                        reset { model | runtime = Page.Positioning anchor }

                Ok (Answer reply) ->
                    ( { model | explorer = Explorer.accept reply explorer }
                    , restoreFragment model.runtime
                    )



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
    launch (Hex model.document.exampleHex) { model | explorer = { explorer | stdin = "" } }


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
            ( next, Cmd.none )
