import { defineConfig, devices } from '@playwright/test';

// Test against an isolated fake project. Never load .env.local or a real account.
export default defineConfig({
  testDir: './tests',
  timeout: 60_000,
  expect: {timeout: 12_000},
  workers: 1,
  reporter: [['list'],['html',{open:'never'}]],
  use: {
    baseURL: 'http://localhost:8099',
    actionTimeout: 12_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? {
      executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
      args:['--no-sandbox','--disable-dev-shm-usage','--no-zygote','--in-process-gpu','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
    } : {},
  },
  projects: [
    {name:'desktop', use:{...devices['Desktop Chrome'],viewport:{width:1440,height:900}}},
    {name:'mobile-web',use:{...devices['Desktop Chrome'],viewport:{width:320,height:740},isMobile: true, hasTouch:true}},
  ],
  webServer: {
    command:'npm run web -- --host localhost --port 8099',
    url:'http://localhost:8099',
    timeout: 120_000,
    reuseExistingServer: false,
    env: {
      CI:'1',
      EXPO_NO_DOTENV:'1',
      EXPO_OFFLINE:'1',
      EXPO_PUBLIC_SUPABASE_URL:'https://gachi-test.invalid',
      EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test_only',
    },
  },
});
