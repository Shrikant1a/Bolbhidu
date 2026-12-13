-- ============================================================================
-- Viral Reel Studio: Production Storage Limits & MIME Restrictions
-- ============================================================================

-- Enforce strict bucket-level size limits (500 MB) and allowed MIME types
update storage.buckets
set
  public = false,
  file_size_limit = 524288000,
  allowed_mime_types = array[
    'video/mp4',
    'video/quicktime',
    'video/webm',
    'image/png',
    'image/jpeg',
    'image/webp',
    'audio/mpeg',
    'audio/mp3',
    'audio/wav',
    'audio/x-wav',
    'audio/wave',
    'audio/vnd.wave'
  ]
where id = 'project-media';

update storage.buckets
set
  public = false,
  file_size_limit = 524288000,
  allowed_mime_types = array['video/mp4']
where id = 'project-exports';
