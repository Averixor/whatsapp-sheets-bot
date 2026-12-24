#!/usr/bin/env node
/** Запускає ланцюг CI без повторного запуску через командну оболонку. */
import { runWithCleanEnv } from './run-with-clean-env.mjs';

runWithCleanEnv('npm', ['run', 'ci:chain']);
