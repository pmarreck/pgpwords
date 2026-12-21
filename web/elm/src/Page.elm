module Page exposing (Action(..), Document, Runtime(..), blank, documentDecoder, view)

import Explorer exposing (Origin(..), ResultState(..))
import Html as H exposing (Html, a, button, code, div, h2, label, p, text)
import Html.Attributes as A exposing (attribute, class, href, id, value)
import Html.Events exposing (onClick, onInput, onSubmit)
import Json.Decode as D
import Json.Encode as E
import Protocol exposing (Row)


type Runtime
    = Starting
    | Positioning String
    | Live
    | FieldsOnly String
    | Offline String


type Action
    = Edit Origin
    | Stdin String
    | Draft String
    | Reset


type alias Document =
    { hero : List (Html Action)
    , rule : List (Html Action)
    , guide : List (Html Action)
    , licenses : String
    , revision : String
    , exampleHex : String
    }


blank : Document
blank =
    Document [] [] [] "" "" ""


documentDecoder : D.Decoder Document
documentDecoder =
    D.map6 Document
        (D.field "hero" (D.list fragment))
        (D.field "rule" (D.list fragment))
        (D.field "guide" (D.list fragment))
        (D.field "licenses" D.string)
        (D.field "revision" D.string)
        (D.field "exampleHex" D.string)



-- Reuse the server-free Markdown fallback. Only accept the tags and
-- attributes used in the guide. Input and CLI output stay text nodes.


fragment : D.Decoder (Html msg)
fragment =
    D.oneOf
        [ D.map text D.string
        , D.field "tag" D.string
            |> D.andThen
                (\tag ->
                    if List.member tag [ "div", "h1", "h2", "p", "code", "pre", "a", "ul", "li", "strong", "em" ] then
                        D.map2 (H.node tag)
                            (D.field "attributes" (D.keyValuePairs D.string)
                                |> D.map (List.filterMap documentAttribute)
                            )
                            (D.field "children" (D.list (D.lazy (\_ -> fragment))))

                    else
                        D.fail "Unknown guide element"
                )
        ]


documentAttribute : ( String, String ) -> Maybe (H.Attribute msg)
documentAttribute ( key, val ) =
    case key of
        "id" ->
            Just (id val)

        "href" ->
            Just (href val)

        "class" ->
            Just (class val)

        _ ->
            Nothing


view : Document -> Runtime -> Explorer.Model -> Html Action
view doc runtime model =
    div [ id "app" ]
        [ H.header []
            [ H.b [] [ H.span [ class "mark", attribute "aria-hidden" "true" ] [], text "PGP word list" ]
            , H.nav []
                [ case runtime of
                    Offline _ ->
                        a [ href "#example" ] [ text "Example" ]

                    _ ->
                        a [ href "#editor" ] [ text "Explorer" ]
                , a [ href "#usage" ] [ text "CLI guide" ]
                , a [ href "#licenses" ] [ text "Licenses" ]
                , a [ href "https://github.com/pmarreck/pgpwords" ] [ text "GitHub ↗" ]
                ]
            ]
        , H.main_ []
            [ div [ class "hero" ] doc.hero
            , div [ class "workspace" ]
                [ div []
                    [ case runtime of
                        Offline _ ->
                            div [ id "fallback" ] doc.rule

                        _ ->
                            editor doc runtime model
                    , p [ id "state", class "tag" ] [ text (runtimeStatus runtime) ]
                    ]
                , H.article [] doc.guide
                ]
            , H.details [ id "licenses" ]
                [ H.summary [] [ text "Runtime and licenses" ]
                , p [] [ text "Lua runs in Wasmoon with an in-memory filesystem. Ghostty displays a prompt for pgpwords only. No shell, server processing or saved input." ]
                , p [] [ text "The page uses locally installed fonts. No font files are distributed." ]
                , H.pre [] [ text doc.licenses ]
                ]
            ]
        , H.footer []
            [ H.span [] [ text ("pgpwords · " ++ doc.revision) ]
            , H.span [] [ a [ href "https://usgraphics.com/products/berkeley-mono" ] [ text "Berkeley Mono" ], text " by U.S. Graphics Company" ]
            , a [ href "#example" ] [ text "Back to example ↑" ]
            ]
        ]


runtimeStatus : Runtime -> String
runtimeStatus runtime =
    case runtime of
        Starting ->
            "Loading the local CLI…"

        Positioning _ ->
            "Opening the requested section…"

        Live ->
            "Local Lua · WebAssembly · No data leaves this page"

        FieldsOnly reason ->
            "Local Lua · Terminal unavailable. " ++ reason

        Offline message ->
            "Static example · " ++ message


interactive : Runtime -> Bool
interactive runtime =
    case runtime of
        Live ->
            True

        FieldsOnly _ ->
            True

        _ ->
            False


editor : Document -> Runtime -> Explorer.Model -> Html Action
editor doc runtime model =
    let
        fields : Explorer.Fields
        fields =
            Explorer.fields model

        command : String
        command =
            Maybe.withDefault model.invocation model.draft

        problem : Bool
        problem =
            case model.state of
                Finished reply ->
                    reply.code /= 0

                Invalid _ ->
                    True

                Running _ ->
                    False

        invalid : Origin -> H.Attribute msg
        invalid origin =
            attribute "aria-invalid"
                (if problem && model.origin == origin then
                    "true"

                 else
                    "false"
                )
    in
    div
        [ id "editor"
        , A.property "inert" (E.bool (not (interactive runtime)))
        , attribute "data-id" (String.fromInt model.id)
        , attribute "aria-busy"
            (if not (interactive runtime) || Explorer.busy model.state then
                "true"

             else
                "false"
            )
        ]
        [ H.section [ id "inputs" ]
            [ div [ class "row" ]
                [ h2 [] [ text "Edit either side" ], button [ id "reset", onClick Reset ] [ text "Reset" ] ]
            , H.small [] [ text "Use made-up data only. Try up to 16 bytes." ]
            , p []
                [ label []
                    [ text "Hex bytes"
                    , H.input (inputAttrs "hex" fields.hex ++ [ onInput (Hex >> Edit), invalid (Hex fields.hex) ]) []
                    ]
                ]
            , label []
                [ text "PGP words"
                , H.textarea (inputAttrs "words" fields.words ++ [ A.rows 2, onInput (Words >> Edit), invalid (Words fields.words) ]) []
                ]
            , H.output [ id "status", attribute "aria-live" "polite" ]
                [ text (status model.state (List.length fields.rows)) ]
            , div [ class "presets" ]
                [ preset "82 82" (Hex "82 82")
                , preset "00 FF FF 00" (Hex "00 FF FF 00")
                , preset "Swap words" (Words "travesty topmost")
                ]
            ]
        , H.section [ id "map" ]
            [ h2 [] [ text "One byte, two words" ]
            , div [] doc.rule
            , H.table [ attribute "aria-label" "Words by byte position. The active word is bold." ]
                [ H.thead [] [ H.tr [] (List.map (\name -> H.th [] [ text name ]) [ "Offset", "Hex", "Even list", "Odd list" ]) ]
                , H.tbody [ id "pairs" ] (List.indexedMap rowView fields.rows)
                ]
            ]
        , H.section [ id "console" ]
            [ div [ class "row" ] [ h2 [] [ text "Run pgpwords" ], preset "Help" (Prompt "--help") ]
            , p [ id "prompt" ]
                [ text "Enter hex, words or CLI arguments. Try "
                , code [] [ text "--encode --endian=big 82 82" ]
                , text " and press Enter. The prompt accepts 256 ASCII characters. No shell or files."
                ]
            , div [ id "tty", A.hidden (interactive runtime && runtime /= Live) ] []
            , H.details []
                [ H.summary [] [ text "Standard input for - or @stdin" ]
                , label []
                    [ text "Sample input (256 characters)"
                    , H.textarea [ id "stdin", A.rows 2, A.maxlength 256, A.spellcheck False, A.autocomplete False, value model.stdin, onInput Stdin ] []
                    ]
                ]
            , H.form [ onSubmit (Edit (Prompt command)) ]
                [ label [ A.for "invocation" ] [ text "Command" ]
                , div [ class "command" ]
                    [ H.input (inputAttrs "invocation" command ++ [ A.maxlength 280, onInput Draft ]) []
                    , button [ A.type_ "submit" ] [ text "Run" ]
                    ]
                ]
            , H.pre [ id "result", attribute "aria-live" "polite" ] [ text (Explorer.output model.state) ]
            , H.small [ id "exit" ]
                [ text (exitStatus model.state)
                , case model.draft of
                    Just _ ->
                        text (" · Previous command: " ++ model.invocation)

                    Nothing ->
                        text ""
                ]
            ]
        ]


inputAttrs : String -> String -> List (H.Attribute msg)
inputAttrs name raw =
    [ id name, value raw, A.autocomplete False, attribute "autocapitalize" "off", A.spellcheck False, attribute "aria-describedby" "status" ]


preset : String -> Origin -> Html Action
preset name origin =
    button [ onClick (Edit origin) ] [ text name ]


rowView : Int -> Row -> Html msg
rowView index row =
    let
        even : Bool
        even =
            modBy 2 index == 0

        parity : String
        parity =
            if even then
                "even"

            else
                "odd"

        cell : Bool -> String -> Html msg
        cell active word =
            H.td []
                [ if active then
                    H.strong [] [ text word ]

                  else
                    text word
                ]
    in
    H.tr [ class parity ]
        [ H.td [] [ text (String.fromInt index ++ " " ++ parity) ]
        , H.td [] [ text row.byte ]
        , cell even row.even
        , cell (not even) row.odd
        ]


exitStatus : ResultState -> String
exitStatus state =
    case state of
        Running _ ->
            "Running…"

        Invalid reason ->
            reason

        Finished reply ->
            "Exit " ++ String.fromInt reply.code


status : ResultState -> Int -> String
status state count =
    case state of
        Finished reply ->
            if reply.code /= 0 then
                reply.stderr

            else if count == 0 then
                "See command output."

            else if count == 1 then
                "1 byte · Stock PGP word list"

            else
                String.fromInt count ++ " bytes · Stock PGP word list"

        _ ->
            exitStatus state
