import { query, queryOne, withTransaction } from "../db";

export interface StaffDocumentRow {
  id: string;
  staff_id: string;
  title: string;
  document_type: string;
  file_url: string;
  uploaded_by_id: string;
  created_at: string;
}

export async function listStaffDocuments(
  staffId: string
): Promise<StaffDocumentRow[]> {
  return query<StaffDocumentRow>(
    `SELECT * FROM staff_documents WHERE staff_id = $1 ORDER BY created_at DESC`,
    [staffId]
  );
}

export async function addStaffDocument(input: {
  staffId: string;
  title: string;
  documentType: string;
  fileUrl: string;
  uploadedById: string;
}): Promise<StaffDocumentRow> {
  const row = await queryOne<StaffDocumentRow>(
    `INSERT INTO staff_documents (staff_id, title, document_type, file_url, uploaded_by_id)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [input.staffId, input.title, input.documentType, input.fileUrl, input.uploadedById]
  );
  if (!row) throw new Error("Could not upload the document");
  return row;
}

/**
 * Saves the document and its file together, in one transaction. The file is
 * kept in the database and served by /api/staff/[id]/documents/[docId]/file.
 */
export async function addStaffDocumentWithFile(input: {
  id: string;
  staffId: string;
  title: string;
  documentType: string;
  uploadedById: string;
  data: Buffer;
  mimeType: string;
  fileName: string;
}): Promise<StaffDocumentRow> {
  return withTransaction(async (client) => {
    const fileUrl = `/api/staff/${input.staffId}/documents/${input.id}/file`;
    const res = await client.query<StaffDocumentRow>(
      `INSERT INTO staff_documents (id, staff_id, title, document_type, file_url, uploaded_by_id)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [input.id, input.staffId, input.title, input.documentType, fileUrl, input.uploadedById]
    );
    await client.query(
      `INSERT INTO staff_document_files (document_id, data, mime_type, file_name, file_size)
       VALUES ($1, $2, $3, $4, $5)`,
      [input.id, input.data, input.mimeType, input.fileName, input.data.length]
    );
    return res.rows[0];
  });
}

export async function getStaffDocumentFile(
  staffId: string,
  docId: string
): Promise<{ title: string; data: Buffer; mimeType: string; fileName: string | null } | null> {
  const row = await queryOne<{ title: string; data: Buffer; mime_type: string; file_name: string | null }>(
    `SELECT d.title, f.data, f.mime_type, f.file_name
       FROM staff_documents d
       JOIN staff_document_files f ON f.document_id = d.id
      WHERE d.id = $1 AND d.staff_id = $2`,
    [docId, staffId]
  );
  return row ? { title: row.title, data: row.data, mimeType: row.mime_type, fileName: row.file_name } : null;
}

export async function deleteStaffDocument(id: string): Promise<boolean> {
  const rows = await query(
    `DELETE FROM staff_documents WHERE id = $1 RETURNING id`,
    [id]
  );
  return rows.length > 0;
}
