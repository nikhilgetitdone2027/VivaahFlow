import { defineConfig } from '@playwright/test'
const port=process.env.SHAADI_TEST_PORT??'4187'
const baseURL='http://127.0.0.1:'+port
export default defineConfig({
  testDir:'tests', fullyParallel:false, workers:1, timeout:45000,
  globalSetup:'./tests/start-local.ts',
  use:{ baseURL,channel:'msedge',trace:'retain-on-failure',viewport:{width:1440,height:1000} }
})
