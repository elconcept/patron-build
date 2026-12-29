-- Only in the isolated Compose database, before loading the E2E fixtures.
begin;
set local role service_role;
do $$
declare
  doc uuid := gen_random_uuid();
  piece jsonb := jsonb_build_object('chunk_index', 0, 'content', 'control',
      'page_no', 2, 'embedding_model', 'test', 'created_at', now());
  known jsonb;
begin
  insert into public.documents(id,user_id,filename) values(doc,'test-pb050','test.pdf');
  perform public.patron_replace_index(doc,
    jsonb_build_array(piece || jsonb_build_object('embedding',array_fill(1,array[384]))), '{}');
  begin
    perform public.patron_replace_index(doc, jsonb_build_array(piece ||
      '{"content":"bad","embedding":"[1,2]"}'::jsonb), '{}');
    raise exception 'Invalid dimension accepted';
  exception when data_exception then null;
  end;
  if not exists (select 1 from public.doc_chunks where document_id = doc and content = 'control'
      and page_no = 2 and extensions.vector_dims(embedding) = 384) then
    raise exception 'Previous index lost after invalid replacement';
  end if;
  select jsonb_object_agg(document_id,revision) into known from public.doc_search_state;
  if jsonb_array_length(public.patron_index_delta(known - doc::text)->'changed') <> 1
    or jsonb_array_length(public.patron_index_delta(known)->'changed') <> 0 then
    raise exception 'Invalid delta after refresh';
  end if;
  delete from public.documents where id = doc;
  if exists (select 1 from public.doc_chunks where document_id = doc)
    or public.patron_index_delta(known)->'removed' <> jsonb_build_array(doc) then
    raise exception 'Invalid delta after deletion';
  end if;
end;
$$;
rollback;
