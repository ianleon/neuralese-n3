import { defineConfig } from '@playwright/test';

const software = process.env.N3_SOFTWARE_WEBGL === '1';
const singleProcess = process.env.N3_HEADLESS_SINGLE_PROCESS === '1';
const softwareFlags = ['--use-angle=swiftshader-webgl', '--enable-unsafe-swiftshader'];
const launchArgs = singleProcess
	? ['--single-process', ...(software ? ['--in-process-gpu', ...softwareFlags] : ['--disable-gpu', '--disable-software-rasterizer'])]
	: software ? softwareFlags : [];

const localUrl = 'http://127.0.0.1:4173/';
export default defineConfig({
	testDir: './tests',
	testMatch: '*.spec.mjs',
	timeout: 15_000,
	workers: 1,
	use: {
		baseURL: process.env.N3_PREVIEW_URL ?? localUrl,
		viewport: { width: 1440, height: 1120 },
		launchOptions: { args: launchArgs },
	},
	webServer: process.env.N3_PREVIEW_URL ? undefined : {
		command: 'npm run build && npm run preview',
		url: localUrl,
	},
});
