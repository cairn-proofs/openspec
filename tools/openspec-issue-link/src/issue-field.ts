// Copyright 2026 Always August, LLC. All rights reserved.

// Read and write one GitHub issue field (an organization-level custom field on
// issues; not a Projects v2 field) through the issue field values REST API.

export class LinkError extends Error {}

/** The one call this module needs from an Octokit instance, so tests can fake it. */
export type Request = (route: string, params: Record<string, unknown>) => Promise<{ data: unknown }>;

interface FieldValue {
  issue_field_id?: number;
  value?: string | number | null;
}

export class IssueField {
  readonly #request: Request;
  readonly #owner: string;
  readonly #repo: string;
  readonly #fieldId: number;

  constructor(request: Request, slug: string, fieldId: number) {
    const parts = slug.split("/");
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
      throw new LinkError(`--repo must look like owner/name, got "${slug}"`);
    }
    this.#request = request;
    [this.#owner, this.#repo] = parts as [string, string];
    this.#fieldId = fieldId;
  }

  /** The field value on the issue, or null when the field is unset. */
  async get(issue: number): Promise<string | number | null> {
    const data = await this.#call("GET /repos/{owner}/{repo}/issues/{issue_number}/issue-field-values", issue, {
      per_page: 100,
    });
    const entry = (data as FieldValue[]).find((v) => v.issue_field_id === this.#fieldId);
    return entry?.value ?? null;
  }

  /**
   * Set the field on the issue. POST adds or updates the named field and
   * leaves the issue's other field values alone; PUT would replace them all.
   */
  async set(issue: number, value: string): Promise<void> {
    await this.#call("POST /repos/{owner}/{repo}/issues/{issue_number}/issue-field-values", issue, {
      issue_field_values: [{ field_id: this.#fieldId, value }],
    });
  }

  async #call(route: string, issue: number, extra: Record<string, unknown>): Promise<unknown> {
    try {
      const { data } = await this.#request(route, {
        owner: this.#owner,
        repo: this.#repo,
        issue_number: issue,
        ...extra,
      });
      return data;
    } catch (error) {
      const status = (error as { status?: number }).status;
      const message = error instanceof Error ? error.message : String(error);
      const prefix = `${route} (${this.#owner}/${this.#repo}#${issue})`;
      throw new LinkError(status === undefined ? `${prefix}: ${message}` : `${prefix}: ${status} ${message}`);
    }
  }
}
