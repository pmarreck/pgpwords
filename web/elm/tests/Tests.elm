module Tests exposing (suite)

import Command
import Expect
import Explorer
import Json.Decode as Decode
import Protocol
import Test exposing (Test, describe, test)


suite : Test
suite =
    describe "PGP explorer"
        [ test "a stale success cannot overwrite a later edit" <|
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
