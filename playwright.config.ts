import {defineConfig} from '@playwright/test';
export default defineConfig({testDir:'./tests',webServer:{command:'npm run dev',url:'http://127.0.0.1:5173',reuseExistingServer:!process.env.CI,env:{VITE_SUPABASE_URL:'https://example.supabase.co',VITE_SUPABASE_ANON_KEY:'test-public-key'}},use:{baseURL:'http://127.0.0.1:5173'}});
