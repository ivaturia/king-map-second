# 🧠 King Insurance MCP — Complete API Test Guide

This MCP server now includes the complete King Insurance API implementation internally. Test all endpoints below.

## ✅ Verify the server is running

```bash
curl -i http://localhost:3000/healthz
```

You should see `ok` response, confirming the server is running.

---

## 🔐 1. Get OAuth Token

```bash
curl -s -X POST "http://localhost:3000/oauth/token" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "grant_type=client_credentials&client_id=test-client&client_secret=test-secret" | jq .
```

Expected output:
```json
{
  "token_type": "Bearer",
  "access_token": "demo_token_...",
  "expires_in": 3600,
  "refresh_token": "refresh_demo_token_..."
}
```

**Save the access_token for the next steps:**
```bash
export ACCESS_TOKEN="your_access_token_here"
```

---

## 📋 2. Test API Endpoints

### Get Quote by ID
```bash
curl -s -X GET "http://localhost:3000/quotes/89e2aefe-a42c-4f7b-80fb-3fce196bf18b" \
  -H "Authorization: Bearer $ACCESS_TOKEN" | jq .
```

### Get Customer by ID
```bash
curl -s -X GET "http://localhost:3000/customers/CUST-123" \
  -H "Authorization: Bearer $ACCESS_TOKEN" | jq .
```

### Create New Quote
```bash
curl -s -X POST "http://localhost:3000/quotes" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "person": {
      "first_name": "Jane",
      "last_name": "Smith",
      "email": "jane@example.com",
      "zipcode": "90210"
    },
    "drivers": [{
      "first_name": "Jane",
      "last_name": "Smith",
      "dob": "1985-06-15",
      "years_licensed": 10
    }],
    "vehicles": [{
      "year": 2020,
      "make": "Honda",
      "model": "Civic",
      "primary_use": "commute",
      "garaging_zip": "90210"
    }]
  }' | jq .
```

### Test Prefill (Minimal Input)
```bash
curl -s -X POST "http://localhost:3000/quotes" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "person": {
      "email": "john@example.com",
      "zipcode": "20871"
    }
  }' | jq .
```

---

## 🧰 3. Test MCP Tools

### List available tools
```bash
curl -s -X POST "http://localhost:3000/mcp" \
  -H "content-type: application/json" \
  -H "accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | jq .
```

### Get a quote by ID (MCP)
```bash
curl -s -X POST "http://localhost:3000/mcp" \
  -H "content-type: application/json" \
  -H "accept: application/json, text/event-stream" \
  -d '{
    "jsonrpc":"2.0","id":2,"method":"tools/call",
    "params":{"name":"quotes.get_by_id","arguments":{"quote_id":"89e2aefe-a42c-4f7b-80fb-3fce196bf18b"}}
  }' | jq .
```

### Get a quote by email & ZIP (MCP)
```bash
curl -s -X POST "http://localhost:3000/mcp" \
  -H "content-type: application/json" \
  -H "accept: application/json, text/event-stream" \
  -d '{
    "jsonrpc":"2.0","id":3,"method":"tools/call",
    "params":{"name":"quotes.get_by_email_zip","arguments":{"email":"john@example.com","zipcode":"20871"}}
  }' | jq .
```

### Create a new quote (MCP)
```bash
curl -s -X POST "http://localhost:3000/mcp" \
  -H "content-type: application/json" \
  -H "accept: application/json, text/event-stream" \
  -d '{
    "jsonrpc":"2.0","id":4,"method":"tools/call",
    "params":{"name":"quotes.create","arguments":{
      "person": {
        "first_name": "Alice",
        "last_name": "Johnson",
        "email": "alice@example.com",
        "zipcode": "10001"
      },
      "drivers": [{
        "first_name": "Alice",
        "last_name": "Johnson",
        "dob": "1988-03-15",
        "years_licensed": 8
      }],
      "vehicles": [{
        "year": 2019,
        "make": "Ford",
        "model": "Focus",
        "primary_use": "pleasure",
        "garaging_zip": "10001"
      }]
    }}
  }' | jq .
```

---

## 🌍 Cloudflare Deployment Testing

Once deployed to Cloudflare Workers, replace `http://localhost:3000` with your worker URL:

```bash
export WORKER_URL="https://your-worker.your-subdomain.workers.dev"

# Test OAuth
curl -s -X POST "$WORKER_URL/oauth/token" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "grant_type=client_credentials&client_id=test-client&client_secret=test-secret"

# Test MCP
curl -s -X POST "$WORKER_URL/mcp" \
  -H "content-type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

---

## ✅ Expected Results

1. **OAuth Token**: Should return a valid Bearer token
2. **API Endpoints**: Should return proper JSON responses with quote/customer data
3. **MCP Tools**: Should return formatted text responses for AI consumption
4. **Prefill**: Should automatically fill in customer data when email+zip matches
5. **Premium Calculation**: Should calculate realistic premiums based on driver/vehicle data

---

## 🔧 Environment Variables

For Cloudflare deployment, set these environment variables:

```bash
KING_CLIENT_ID=your_client_id
KING_CLIENT_SECRET=your_client_secret
```

---

## 📝 Notes

- All endpoints support CORS for browser access
- OAuth tokens expire after 1 hour (demo implementation)
- Data is stored in-memory (resets on worker restart)
- Premium calculation includes age, vehicle, and driver experience factors
- Customer prefill works for email+zip combinations
