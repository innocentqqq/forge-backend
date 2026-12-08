module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/lib'],
  clearMocks: true,
  testMatch: ['**/*.test.ts'],
  verbose: true,
};
