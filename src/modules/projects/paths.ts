const seg = encodeURIComponent;

export const orgPath = (org: string) => `/orgs/${seg(org)}`;
export const projectPath = (p: { orgKey: string; key: string }) => `/projects/${seg(p.orgKey)}/${seg(p.key)}`;
