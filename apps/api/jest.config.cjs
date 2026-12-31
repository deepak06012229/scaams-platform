module.exports = {
  rootDir: '../..',
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: [
    '<rootDir>/tests/phase1/**/*.spec.ts',
    '<rootDir>/tests/phase2/**/*.spec.ts',
    '<rootDir>/tests/phase3/**/*.spec.ts',
    '<rootDir>/tests/phase4/**/*.spec.ts',
  ],
  testTimeout: 30000,
  moduleFileExtensions: ['ts', 'js', 'json'],
  transform: {
    '^.+\\.ts$': [
      'ts-jest',
      {
        tsconfig: '<rootDir>/apps/api/tsconfig.json',
      },
    ],
  },
  moduleNameMapper: {
    '^@scaams/constants$': '<rootDir>/packages/constants/src/index.ts',
    '^@scaams/shared-types$': '<rootDir>/packages/shared-types/src/index.ts',
    '^@scaams/validation$': '<rootDir>/packages/validation/src/index.ts',
    '^@scaams/api-client$': '<rootDir>/packages/api-client/src/index.ts',
    '^@scaams/ui-tokens$': '<rootDir>/packages/ui-tokens/src/index.ts',
  },
};
