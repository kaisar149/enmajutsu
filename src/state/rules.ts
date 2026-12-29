import { create } from 'zustand';
import { currentRules, type Rules } from '../engine/rules';
import { catalog } from './store';

/** The open project's built-in rules. Replaced when a project is opened. */
export const useRules = create<{ rules: Rules }>()(() => ({ rules: currentRules(catalog) }));
