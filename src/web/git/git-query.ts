/** `url` of a git request, with the environment of the session when it has one. */
export function withEnvironment(url: string, environment: string | undefined): string {
  return environment === undefined ? url : `${url}&environment=${encodeURIComponent(environment)}`;
}
