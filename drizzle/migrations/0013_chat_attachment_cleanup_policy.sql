DROP POLICY IF EXISTS "Users remove unlinked chat attachments" ON storage.objects;
CREATE POLICY "Users remove unlinked chat attachments"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'chat-attachments'
    AND split_part(name, '/', 2) = auth.uid()::text
    AND EXISTS (
      SELECT 1 FROM public.conversation_participants cp
      WHERE cp.conversation_id::text = split_part(name, '/', 1)
        AND cp.user_id = auth.uid()
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.messages m WHERE m.attachment_path = storage.objects.name
    )
  );