# 🧠 King Insurance MCP — Quick Test Guide

> ⚠️ **IMPORTANT**: Before pushing to GitHub or deploying to Cloudflare, **ALL TESTS MUST PASS**. See [DEPLOYMENT_RULES.md](./DEPLOYMENT_RULES.md) for details.

Once your server is running (`npm run dev` or `npm start`), you can test your **MCP endpoint** directly with these commands.

## ✅ Verify the server is running

```bash
curl -i http://localhost:3000/mcp
```

You should see a `405` or `400` (expected), confirming the port is open.

---

## 🧰 1. List available tools

```bash
curl -s -X POST "http://localhost:3000/mcp" \
  -H "content-type: application/json" \
  -H "accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | jq .
```

Expected output:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "tools": ["quotes.get_by_id", "quotes.get_by_email_zip", "quotes.create"]
  }
}
```

---

## 🔎 2. Get a quote by ID

```bash
curl -s -X POST "http://localhost:3000/mcp" \
  -H "content-type: application/json" \
  -H "accept: application/json, text/event-stream" \
  -d '{
    "jsonrpc":"2.0","id":2,"method":"tools/call",
    "params":{"name":"quotes.get_by_id","arguments":{"quote_id":"89e2aefe-a42c-4f7b-80fb-3fce196bf18b"}}
  }' | jq .
```

---

## 📧 3. Get a quote by email & ZIP

```bash
curl -s -X POST "http://localhost:3000/mcp" \
  -H "content-type: application/json" \
  -H "accept: application/json, text/event-stream" \
  -d '{
    "jsonrpc":"2.0","id":3,"method":"tools/call",
    "params":{"name":"quotes.get_by_email_zip","arguments":{"email":"john@example.com","zip":"20871"}}
  }' | jq .
```

---

## 🆕 4. Create a demo quote

```bash
curl -s -X POST "http://localhost:3000/mcp" \
  -H "content-type: application/json" \
  -H "accept: application/json, text/event-stream" \
  -d '{
    "jsonrpc":"2.0","id":4,"method":"tools/call",
    "params":{"name":"quotes.create","arguments":{
      "id":"f3a349b5-a83d-40f8-8702-80fb-3fce196bf181ca",
      "email":"dev.tester@insurance.com",
      "zip":"75035",
      "vehicle":"2021 Toyota Camry",
      "premiumSixMonths":799.99
    }} }' | jq .
```

---

## 💬 Notes

* Always include both in the header:
  `-H "accept: application/json, text/event-stream"`
* `jq` is optional — it just formats JSON output.
* Works seamlessly with **ChatGPT Dev Mode → Add your server → URL: `http://localhost:3000/mcp`**.

---

## 🌍 Public Endpoint Testing (for Cloudflare / Codespaces / ngrok)

If you’ve deployed or exposed your MCP server publicly, replace the base URL with your public HTTPS endpoint.

### Example placeholder

Set an environment variable once:

```bash
export MCP_PUBLIC_URL="https://<YOUR_PUBLIC_URL>/mcp"
```

Then reuse it for all curl tests:

```bash
# 🔹 List available tools
curl -s -X POST "$MCP_PUBLIC_URL" \
  -H "content-type: application/json" \
  -H "accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | jq .

# 🔹 Get a quote by ID
curl -s -X POST "$MCP_PUBLIC_URL" \
  -H "content-type: application/json" \
  -H "accept: application/json, text/event-stream" \
  -d '{
    "jsonrpc":"2.0","id":2,"method":"tools/call",
    "params":{"name":"quotes.get_by_id","arguments":{"quote_id":"89e2aefe-a42c-4f7b-80fb-3fce196bf18b"}}
  }' | jq .

# 🔹 Get a quote by email & ZIP
curl -s -X POST "$MCP_PUBLIC_URL" \
  -H "content-type: application/json" \
  -H "accept: application/json, text/event-stream" \
  -d '{
    "jsonrpc":"2.0","id":3,"method":"tools/call",
    "params":{"name":"quotes.get_by_email_zip","arguments":{"email":"john@example.com","zip":"20871"}}
  }' | jq .

# 🔹 Create a demo quote
curl -s -X POST "$MCP_PUBLIC_URL" \
  -H "content-type: application/json" \
  -H "accept: application/json, text/event-stream" \
  -d '{
    "jsonrpc":"2.0","id":4,"method":"tools/call",
    "params":{"name":"quotes.create","arguments":{
      "id":"f3a349b5-a83d-40f8-8702-80fb-3fce196bf181ca",
      "email":"dev.tester@insurance.com",
      "zip":"75035",
      "vehicle":"2021 Toyota Camry",
      "premiumSixMonths":799.99
    }} }' | jq .
```

✅ Tip:
When testing via **ChatGPT Dev Mode**, use the same `$MCP_PUBLIC_URL` as the “Server URL”.

---
