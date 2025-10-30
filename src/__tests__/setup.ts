import { jest } from '@jest/globals';

// Mock the API module
jest.mock('../api', () => ({
  api: {
    getQuoteById: jest.fn(),
    getQuoteByEmailAndZip: jest.fn(),
    createQuote: jest.fn()
  }
}));