module Explorer exposing (Fields, Model, Origin(..), ResultState(..), accept, begin, busy, fields, initial, invoke, output)

import Command
import Json.Encode as E
import Protocol exposing (Reply, Row)


type Origin
    = Hex String
    | Words String
    | Prompt String


type ResultState
    = Running (List String)
    | Invalid String
    | Finished Reply


type alias Model =
    { id : Int
    , origin : Origin
    , stdin : String
    , invocation : String
    , draft : Maybe String
    , state : ResultState
    }


initial : Model
initial =
    { id = 0, origin = Hex "", stdin = "", invocation = "", draft = Nothing, state = Running [] }


begin : Origin -> Model -> Model
begin origin old =
    let
        command : String
        command =
            case origin of
                Hex raw ->
                    "pgpwords --encode -- '" ++ String.trim raw ++ "'"

                Words raw ->
                    "pgpwords --decode -- '" ++ String.trim raw ++ "'"

                Prompt line ->
                    if String.startsWith "pgpwords " (String.trimLeft line) || String.trim line == "pgpwords" then
                        line

                    else
                        "pgpwords " ++ line

        next : Model
        next =
            { old | id = old.id + 1, origin = origin, invocation = command, draft = Nothing }
    in
    case arguments origin old.stdin of
        Err message ->
            { next | state = Invalid message }

        Ok args ->
            { next | state = Running args }


arguments : Origin -> String -> Result String (List String)
arguments origin stdin =
    case origin of
        Hex raw ->
            field "--encode" raw

        Words raw ->
            field "--decode" raw

        Prompt line ->
            if String.contains "\u{0000}" stdin || String.length stdin > 256 then
                Err "Use up to 256 characters without NUL for standard input."

            else
                Command.parse line


field : String -> String -> Result String (List String)
field option raw =
    let
        value : String
        value =
            String.trim raw
    in
    if String.isEmpty value || value == "-" || value == "@stdin" then
        Err "Enter hex bytes or PGP words."

    else if String.contains "\u{0000}" raw || String.contains "\u{001F}" raw then
        Err "Remove control characters from the input."

    else if String.length raw > 256 || (option == "--decode" && List.length (String.words value) > 16) then
        Err "Try up to 16 bytes or words (256 characters)."

    else
        Ok [ option, "--", value ]


invoke : List String -> Model -> E.Value
invoke args model =
    E.object
        [ ( "tag", E.string "run" )
        , ( "id", E.int model.id )
        , ( "args", E.list E.string args )
        , ( "stdin", E.string (standardInput model) )
        ]


standardInput : Model -> String
standardInput model =
    case model.origin of
        Prompt _ ->
            model.stdin

        _ ->
            ""


busy : ResultState -> Bool
busy state =
    case state of
        Running _ ->
            True

        _ ->
            False


accept : Reply -> Model -> Model
accept reply model =
    if reply.id /= model.id || not (busy model.state) then
        model

    else if List.length reply.rows > 16 then
        { model | state = Invalid "Try up to 16 bytes." }

    else if reply.code == 0 && String.isEmpty (String.trim reply.stdout) && not (isCommand model.origin) then
        { model | state = Invalid "Enter at least one byte." }

    else
        { model | state = Finished reply }


isCommand : Origin -> Bool
isCommand origin =
    case origin of
        Prompt _ ->
            True

        _ ->
            False


output : ResultState -> String
output state =
    case state of
        Running _ ->
            ""

        Invalid message ->
            message

        Finished reply ->
            [ reply.stdout, reply.stderr ] |> List.filter (not << String.isEmpty) |> String.join "\n"


type alias Fields =
    { hex : String, words : String, rows : List Row }


fields : Model -> Fields
fields model =
    let
        rows : List Row
        rows =
            case model.state of
                Finished reply ->
                    reply.rows

                _ ->
                    []

        hex : String
        hex =
            String.join " " (List.map .byte rows)

        words : String
        words =
            String.join " " (List.indexedMap selectedWord rows)
    in
    case model.origin of
        Hex raw ->
            { hex = raw, words = words, rows = rows }

        Words raw ->
            { hex = hex, words = raw, rows = rows }

        Prompt _ ->
            { hex = hex, words = words, rows = rows }


selectedWord : Int -> Row -> String
selectedWord offset row =
    if modBy 2 offset == 0 then
        row.even

    else
        row.odd
