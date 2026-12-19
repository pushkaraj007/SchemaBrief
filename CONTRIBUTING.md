# Contributing to SchemaBrief

Thank you for helping make SchemaBrief better.

## Development Workflow

1. Fork and clone the repository:
   ```bash
   git clone https://github.com/pushkaraj007/schemabrief.git
   cd schemabrief
   npm install
   ```
2. Start the local dev server:
   ```bash
   npm run dev
   ```
3. Before opening a pull request, run all checks:
   ```bash
   npm run lint
   npm test
   npm run build
   ```

## Guidelines

- **Preserve local-first privacy:** Never send user files, schemas, rows, or SQL text to external servers.
- **Keep modules focused:** Prefer small, testable engine helpers and clean React components.
- **No unsafe sinks:** Do not introduce `dangerouslySetInnerHTML`, `eval()`, `window.alert()`, or unescaped HTML interpolation.
- **Update tests & changelog:** Add Vitest coverage for parser/guard/backend changes and update `CHANGELOG.md` for user-visible releases.

## License

By contributing, you agree that your contributions will be licensed under the [MIT License](./LICENSE).
