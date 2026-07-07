export interface Tag {
  id: string;
  name: string;
  color: string;
  scope: string;
  created_at: string;
}

export interface TagInput {
  name: string;
  color: string;
  scope?: string;
}
