# Bedrock JSON schemas (vendored)

Copied from Mojang/bedrock-samples `metadata/json_schemas` (server block, block
components, item and the common files they reference). Used by
`tests/test_bedrock_schemas.py` so the pack's blocks and items are checked
against what the game accepts for their `format_version`. A block that fails
this schema loads in game as the placeholder "Unknown" cube.

Refresh with:

    gh api repos/Mojang/bedrock-samples/contents/metadata/json_schemas/<path> -H "Accept: application/vnd.github.raw"
