# 🚀 Deployment Rules

## **CRITICAL RULE: All Tests Must Pass Before Deployment**

**Before pushing code to GitHub or deploying to Cloudflare, you MUST:**

1. ✅ Run all tests: `npm test`
2. ✅ Verify **ALL TESTS PASS** (100% pass rate required)
3. ✅ Fix any failing tests before proceeding
4. ✅ Get confirmation that tests pass before pushing/deploying

### Pre-Deployment Checklist

- [ ] Run `npm test` and verify all tests pass
- [ ] Fix any failing tests
- [ ] Re-run tests to confirm fixes
- [ ] **Only then** proceed with git push or Cloudflare deployment

### Commands

```bash
# Run tests
npm test

# Deploy to Cloudflare (only after tests pass)
npm run deploy

# Push to GitHub (only after tests pass)
git push origin master
```

### Failure Policy

**If any test fails:**
- ❌ **DO NOT** push to GitHub
- ❌ **DO NOT** deploy to Cloudflare
- ✅ **DO** fix the failing test(s)
- ✅ **DO** verify all tests pass again
- ✅ **DO** get confirmation before proceeding

### Automated Enforcement

Consider adding a pre-push hook or CI/CD check in the future to enforce this rule automatically.

