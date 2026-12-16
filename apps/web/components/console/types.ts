export type ConsoleApplication = {
  id: string;
  type: 'researcher_deposit' | 'keyholder';
  user_id: string;
  email: string;
  display_name: string;
  public_name: string;
  field: string | null;
  subject: string | null;
  years: string | null;
  material_description: string | null;
  est_size_gb: number | null;
  file_types: string[];
  rights_statement: string | null;
  references: { text?: string }[] | string[];
  details: Record<string, unknown>;
  status: 'submitted' | 'info_requested' | 'approved' | 'declined';
  decision_note: string | null;
  reviewer_id: string | null;
  approvals: number;
  approved_by_me: boolean;
  created_at: string;
  updated_at: string;
};

export const TYPE_LABEL = { researcher_deposit: 'Deposit request', keyholder: 'Keyholder request' } as const;
export const STATUS_LABEL = { submitted: 'Pending', info_requested: 'Info requested', approved: 'Approved', declined: 'Declined' } as const;
