{
  "version": "1.0",
  "model": "gpt-5",
  "messages": [
    {
      "role": "system",
      "content": "You are an AI assistant for King Insurance. You can access real-time insurance quote data using Model Context Protocol (MCP) tools exposed by the King Insurance MCP server."
    },
    {
      "role": "user",
      "content": "Can you check if I already have a quote using my email john@example.com and ZIP code 20871?"
    }
  ],
  "mcpServers": {
    "king-insurance": {
      "url": "https://foul-hex-pj9q4xxr496f46q-3000.app.github.dev/mcp"
    }
  },
  "temperature": 0.2,
  "max_tokens": 400,
  "stream": false,
  "tools": [
    {
      "name": "quotes.get_by_id",
      "description": "Return a quote by its ID",
      "parameters": {
        "type": "object",
        "properties": {
          "quote_id": { "type": "string" }
        },
        "required": ["quote_id"]
      }
    },
    {
      "name": "quotes.get_by_email_zip",
      "description": "Lookup a quote using email and ZIP code",
      "parameters": {
        "type": "object",
        "properties": {
          "email": { "type": "string" },
          "zip": { "type": "string" }
        },
        "required": ["email", "zip"]
      }
    },
    {
      "name": "quotes.create",
      "description": "Create a demo quote",
      "parameters": {
        "type": "object",
        "properties": {
          "id": { "type": "string" },
          "email": { "type": "string" },
          "zip": { "type": "string" },
          "vehicle": { "type": "string" },
          "premiumSixMonths": { "type": "number" }
        },
        "required": ["id", "email", "zip", "vehicle", "premiumSixMonths"]
      }
    }
  ]
}
