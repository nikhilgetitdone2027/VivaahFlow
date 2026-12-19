import tseslint from 'typescript-eslint'
export default [
  { ignores:['dist/**','node_modules/**','postman/**','playwright-report/**','test-results/**','data/**'] },
  ...tseslint.configs.recommended
]
