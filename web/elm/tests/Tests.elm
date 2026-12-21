module Tests exposing (suite)

import Command
import Expect
import Explorer
import Json.Decode as Decode
import LineEditor
import Protocol
import Test exposing (Test, describe, test)


suite : Test
suite =
    describe "PGP explorer"
        [ test "the insertion point, not the end, determines each edit" <|
            \_ ->
                let
                    submit : String -> List String
                    submit data =
                        LineEditor.init { limit = 256, historyLimit = 20 }
                            |> LineEditor.feed (data ++ "\u{000D}")
                            |> Tuple.second
                in
                [ "82 82"
                , "82 2\u{001B}[D8"
                , "82 082\u{001B}[D\u{001B}[D\u{007F}"
                , "82 802\u{001B}[D\u{001B}[D\u{001B}[3~"
                ]
                    |> List.map submit
                    |> Expect.equal (List.repeat 4 [ "82 82" ])
        , test "split arrows and pasted newlines preserve the real draft" <|
            \_ ->
                let
                    ( line, submissions ) =
                        LineEditor.init { limit = 256, historyLimit = 20 }
                            |> LineEditor.feed "82 2\u{001B}["
                            |> Tuple.first
                            |> LineEditor.feed "D"

                    pasted : LineEditor.Editor
                    pasted =
                        LineEditor.paste "8\n" line
                in
                ( submissions, LineEditor.snapshot pasted, LineEditor.position { columns = 8, prefix = 5 } pasted )
                    |> Expect.equal ( [], { text = "82 82", cursor = 4 }, { row = 1, column = 1 } )
        , test "a stale success cannot overwrite a later edit" <|
            \_ ->
                let
                    pending : Explorer.Model
                    pending =
                        Explorer.initial |> Explorer.begin (Explorer.Hex "82") |> Explorer.begin (Explorer.Hex "E5")
                in
                Explorer.accept (Protocol.Reply 1 0 "miser" "" []) pending
                    |> Expect.equal pending
        , test "quoted payloads are individual arguments" <|
            \_ ->
                Command.parse "pgpwords --decode 'topmost Istanbul'"
                    |> Expect.equal (Ok [ "--decode", "topmost Istanbul" ])
        , test "implicit program and separate flags" <|
            \_ ->
                Command.parse "--encode --endian big 82 82"
                    |> Expect.equal (Ok [ "--encode", "--endian", "big", "82", "82" ])
        , test "a quote cannot silently eat the rest of the command" <|
            \_ ->
                Command.parse "pgpwords -d 'topmost"
                    |> Expect.equal (Err "Close the quoted argument.")
        , test "stdin and argument data are distinct" <|
            \_ ->
                Command.parse "pgpwords --decode -"
                    |> Expect.equal (Ok [ "--decode", "-" ])
        , test "capture a diagnostic from the engine" <|
            \_ ->
                Decode.decodeString Protocol.decoder """{"id":7,"code":1,"stdout":"","stderr":"bad input","rows":[]}"""
                    |> Result.map .stderr
                    |> Expect.equal (Ok "bad input")
        , test "missing fields, wrong types and invalid rows fail" <|
            \_ ->
                [ "{}"
                , """{"id":1,"code":0,"stdout":"E5","stderr":null,"rows":[]}"""
                , """{"id":1,"code":0,"stdout":"E5","stderr":"","rows":[{"byte":"X","offset":0,"even":"a","odd":"b"}]}"""
                , """{"id":1,"code":"0","stdout":"E5","stderr":"","rows":[]}"""
                ]
                    |> List.filterMap (Decode.decodeString Protocol.decoder >> Result.toMaybe)
                    |> Expect.equal []
        ]
