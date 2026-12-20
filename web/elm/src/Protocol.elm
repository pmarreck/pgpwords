module Protocol exposing (Reply, Row, decoder)

import Json.Decode as D exposing (Decoder)


type alias Row =
    { byte : String, even : String, odd : String }


type alias Reply =
    { id : Int, code : Int, stdout : String, stderr : String, rows : List Row }


decoder : Decoder Reply
decoder =
    D.map5 Reply
        (D.field "id" D.int)
        (D.field "code" D.int)
        (D.field "stdout" D.string)
        (D.field "stderr" D.string)
        (D.field "rows" (D.list rowDecoder))
        |> D.andThen validate


validate : Reply -> Decoder Reply
validate reply =
    if reply.id < 0 || reply.code < 0 || reply.code > 255 then
        D.fail "Invalid request or exit status"

    else if reply.code /= 0 && (reply.stderr == "" || not (List.isEmpty reply.rows)) then
        D.fail "Expected a diagnostic without rows"

    else if reply.code == 0 && reply.stderr /= "" then
        D.fail "Unexpected error on success"

    else
        D.succeed reply


rowDecoder : Decoder Row
rowDecoder =
    D.map3 Row
        (D.field "byte" D.string)
        (D.field "even" D.string)
        (D.field "odd" D.string)
        |> D.andThen
            (\row ->
                if String.length row.byte == 2 && String.all Char.isHexDigit row.byte && validWord row.even && validWord row.odd then
                    D.succeed row

                else
                    D.fail "Invalid PGP word pair"
            )


validWord : String -> Bool
validWord word =
    not (String.isEmpty word) && String.all Char.isAlpha word
