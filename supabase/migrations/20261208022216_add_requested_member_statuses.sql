-- Add the requested congregation-specific membership lifecycle options.
-- Labels use snake_case in PostgreSQL; the client displays human-readable names.
begin;

alter type ihtcms.member_status add value if not exists 'left';
alter type ihtcms.member_status add value if not exists 'dead';
alter type ihtcms.member_status add value if not exists 'no_more_with_us';
alter type ihtcms.member_status add value if not exists 'travelled';

commit;
