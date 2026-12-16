/**
 * Feature flags for CampusForge frontend.
 * AI features are paused unless VITE_ENABLE_AI=true is configured.
 */
export const isAiEnabled = () => import.meta.env.VITE_ENABLE_AI === 'true';

export default { isAiEnabled };
