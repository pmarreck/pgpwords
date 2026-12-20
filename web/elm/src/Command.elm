module Command exposing (parse)


type alias Scan =
    { args : List String
    , token : Maybe (List Char)
    , quote : Maybe Char
    }


finish : Scan -> Scan
finish scan =
    case scan.token of
        Nothing ->
            scan

        Just word ->
            { scan | args = String.fromList (List.reverse word) :: scan.args, token = Nothing }



-- The form also allows room for the executable name and flags.
-- @big_o {"function":"Command.parse","id":"argv","n":"characters","work":"character visits","model":"O(n)"}


parse : String -> Result String (List String)
parse line =
    if String.length line > 280 || not (String.all (\c -> c >= ' ' && c <= '~') line) then
        Err "Enter up to 280 printable ASCII characters."

    else
        tokenize line


tokenize : String -> Result String (List String)
tokenize line =
    let
        scan : Scan
        scan =
            String.foldl step { args = [], token = Nothing, quote = Nothing } line
    in
    case scan.quote of
        Just _ ->
            Err "Close the quoted argument."

        Nothing ->
            case List.reverse (finish scan).args of
                "pgpwords" :: args ->
                    Ok args

                args ->
                    Ok args


step : Char -> Scan -> Scan
step char scan =
    if scan.quote == Just char then
        { scan | quote = Nothing }

    else if scan.quote == Nothing && (char == '"' || char == '\'') then
        { scan | quote = Just char, token = Just (Maybe.withDefault [] scan.token) }

    else if scan.quote == Nothing && char == ' ' then
        finish scan

    else
        { scan | token = Just (char :: Maybe.withDefault [] scan.token) }
