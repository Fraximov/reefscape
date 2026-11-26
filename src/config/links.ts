export const githubRepoUrl = import.meta.env.VITE_GITHUB_REPO_URL ?? 'https://github.com/Fraximov/reefscape';
export const feedbackUrl = import.meta.env.VITE_FEEDBACK_URL ?? (githubRepoUrl ? `${githubRepoUrl}/issues` : '');
export const donateUrl = import.meta.env.VITE_DONATE_URL ?? '';
