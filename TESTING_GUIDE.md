# King Insurance MCP Server - Testing Guide

This guide explains how to test the MCP server and validate all conversation starters.

## Quick Test Commands

```bash
# Test all conversation starters
npm run test:conversation

# Run unit tests
npm test

# Test MCP endpoint directly
curl -X POST "https://king-insurance-mcp.ivaturi.workers.dev/mcp" \
  -H "content-type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'
```

## Test Files

### 1. `test-conversation-starters.js`
Comprehensive test script that validates all conversation starter scenarios:

- ✅ Basic Quote Request
- ✅ Email/ZIP Lookup  
- ✅ Quote ID Lookup
- ✅ Insurance Lapse Scenario
- ✅ Price Comparison
- ✅ Bundled Insurance
- ✅ Multi-Driver Policy

**Run:** `npm run test:conversation`

### 2. `src/__tests__/conversation-starters.test.ts`
Unit tests for conversation starter scenarios using Jest/Vitest framework.

**Run:** `npm test`

### 3. `src/__tests__/worker.test.ts`
Unit tests for MCP tool handlers and API integration.

**Run:** `npm test`

## Manual Testing

### Test Tools/List Endpoint
```bash
curl -X POST "https://king-insurance-mcp.ivaturi.workers.dev/mcp" \
  -H "content-type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'
```

### Test Quote Retrieval
```bash
curl -X POST "https://king-insurance-mcp.ivaturi.workers.dev/mcp" \
  -H "content-type: application/json" \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"quotes.get_by_id","arguments":{"quote_id":"89e2aefe-a42c-4f7b-80fb-3fce196bf18b"}}}'
```

### Test Email/ZIP Lookup
```bash
curl -X POST "https://king-insurance-mcp.ivaturi.workers.dev/mcp" \
  -H "content-type: application/json" \
  -d '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"quotes.get_by_email_zip","arguments":{"email":"john@example.com","zipcode":"20871"}}}'
```

### Test Quote Creation
```bash
curl -X POST "https://king-insurance-mcp.ivaturi.workers.dev/mcp" \
  -H "content-type: application/json" \
  -d '{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"quotes.create","arguments":{"person":{"first_name":"John","last_name":"Smith","email":"john.smith@example.com","zipcode":"20871","dob":"1985-03-15"},"drivers":[{"first_name":"John","last_name":"Smith","dob":"1985-03-15","years_licensed":15}],"vehicles":[{"year":2020,"make":"Honda","model":"Accord","primary_use":"commute","garaging_zip":"20871"}]}}}'
```

## ChatGPT Integration Testing

### MCP Configuration
When configuring the MCP server in ChatGPT, use:
- **Endpoint URL:** `https://king-insurance-mcp.ivaturi.workers.dev/mcp`
- **No authentication required** (secrets are handled internally)

### Expected Behavior
The MCP server should:
1. ✅ Respond to `tools/list` with proper JSON Schema definitions
2. ✅ Handle `tools/call` requests for all three tools
3. ✅ Return properly formatted responses with ChatGPT instructions
4. ✅ Use internal API with automatic OAuth token management

### Troubleshooting

**Error: "Failed to build actions from MCP endpoint"**
- ✅ **FIXED:** Added proper JSON Schema definitions to tools/list response
- ✅ **FIXED:** Included detailed descriptions and input schemas
- ✅ **FIXED:** Ensured all required fields are properly defined

**Error: "Unauthorized" responses**
- ✅ **FIXED:** MCP tools now automatically use Cloudflare secrets
- ✅ **FIXED:** Internal API handles OAuth token generation
- ✅ **FIXED:** No manual token management required

## Test Results Summary

```
📊 Test Results:
   ✅ Passed: 7/7 conversation starters
   ❌ Failed: 0
   📈 Success Rate: 100%

🎉 All tests passed! Your MCP server is ready for ChatGPT integration.
```

## Next Steps

1. **Configure in ChatGPT:** Use the MCP endpoint URL in ChatGPT's connector settings
2. **Test Conversations:** Try the conversation starters in ChatGPT
3. **Monitor Logs:** Use `npx wrangler tail` to monitor real-time usage
4. **Scale:** Consider upgrading to Cloudflare D1 database for production data storage

## Files Modified for Testing

- ✅ `src/worker.ts` - Added proper JSON Schema definitions
- ✅ `test-conversation-starters.js` - Comprehensive test script
- ✅ `src/__tests__/conversation-starters.test.ts` - Unit tests
- ✅ `package.json` - Added test:conversation script
- ✅ `README.md` - This testing guide
