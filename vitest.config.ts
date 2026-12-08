import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config';

// Server tests create and migrate real disposable databases, one at a time.
export default mergeConfig(viteConfig, defineConfig({ test: { maxWorkers: 1, testTimeout: 30_000, hookTimeout: 30_000 } }));
