-- SAMPLE DATA ONLY. Invented names and amounts. Needs the two sample sign-ins, which install.sh creates first.
update public.profiles set role='admin', full_name='משרד לדוגמה' where email='office@example.test';
insert into public.office_settings(key,value) values('require_admin_mfa','off') on conflict (key) do update set value=excluded.value;
set search_path=public;
insert into clients(id,user_id,full_name,business_name,business_type,business_id,address,phone,office_access) values
 ('20000000-0000-0000-0000-000000000001',(select id from auth.users where email='business@example.test'),'בעלים לדוגמה','עסק לדוגמה','עוסק מורשה','123456782','רחוב הדוגמה 1, באר שבע','080000000',true),
 ('20000000-0000-0000-0000-000000000002',null,'עמותה לדוגמה','עמותה לדוגמה','עמותה','580000008','רחוב הדוגמה 2, באר שבע','080000001',true),
 ('20000000-0000-0000-0000-000000000003',null,'פטור לדוגמה','פטור לדוגמה','עוסק פטור','000000026','רחוב הדוגמה 3, באר שבע','080000002',true);
select set_config('request.jwt.claims',json_build_object('sub',(select id from auth.users where email='office@example.test'),'role','authenticated')::text,false);
do $$
declare b uuid := '20000000-0000-0000-0000-000000000001'; a uuid := '20000000-0000-0000-0000-000000000002'; i int; c acc_contacts; s acc_contacts; d acc_documents; dt date; t text; ln jsonb; tot numeric; pay jsonb; cr int := 0;
 units text[] := array['יחידה','שעה','יום','ק"ג','מטר']; items text[] := array['שעות ייעוץ','התקנת ציוד','שירות חודשי','חומרי עבודה','הדרכה','תחזוקה – ביקור','משלוח'];
 cats text[] := array['5100','5200','6000','6050','6200','6300','6400','6500','6600','6700','6800','1500'];
begin
 for i in 1..24 loop insert into acc_contacts(client_id,kind,name,tax_id,address,phone,is_vat_dealer) values(b,'customer','לקוח לדוגמה '||i,case when i%3>0 then '123456782' else '' end,'רחוב הדוגמה '||i||', באר שבע','08'||lpad(i::text,7,'0'),i%3>0); end loop;
 for i in 1..10 loop insert into acc_contacts(client_id,kind,name,tax_id) values(b,'supplier','ספק לדוגמה '||i,'123456782'); end loop;
 for i in 1..400 loop
  dt := date '2026-01-01' + (i*345/400);
  select * into c from acc_contacts where client_id=b and kind='customer' and code = 1+i%24;
  t := (array['invoice','invoice_receipt','invoice','payment_request','invoice_receipt','invoice','quote','invoice_receipt'])[1+i%8];
  select jsonb_agg(jsonb_build_object('description',items[1+(i+k)%7],'unit',units[1+(i+k)%5],'qty',case when (i+k)%6=0 then 2.5 else 1+(i+k)%4 end,'price',90+((i*37+k*53)%900)+case when i%5=0 then 0.9 else 0 end)) into ln from generate_series(1,1+i%3) k;
  select round(sum((x->>'qty')::numeric*(x->>'price')::numeric),2) into tot from jsonb_array_elements(ln) x;
  tot := tot - case when i%9=0 then 50 else 0 end;
  if i%4<>0 and i%25<>0 then tot := tot + round(tot*0.18,2); end if;
  pay := case when t<>'invoice_receipt' then '[]'::jsonb when i%16=1 then jsonb_build_array(jsonb_build_object('method','check','amount',round(tot/2,2),'date',dt+30,'bank','12','branch','600','account','100200','ref',(1000+i)::text),jsonb_build_object('method','check','amount',tot-round(tot/2,2),'date',dt+60,'bank','12','branch','600','account','100200','ref',(2000+i)::text))
     else jsonb_build_array(jsonb_build_object('method',(array['cash','transfer','credit','bit'])[1+(i/2)%4],'amount',tot,'date',dt,'ref','')) end;
  insert into acc_documents(client_id,doc_type,doc_date,due_date,contact_id,customer,lines,discount,vat_mode,payments)
   values(b,t,dt,case when t='invoice' then dt+30 end,case when i%10>0 then c.id end,jsonb_build_object('name',case when i%10>0 then c.name else 'לקוח מזדמן' end,'tax_id',case when i%10>0 then c.tax_id else '' end,'address',c.address,'phone',c.phone),ln,case when i%9=0 then 50 else 0 end,case when i%25=0 then 'exempt' when i%4=0 then 'incl' else 'excl' end,pay) returning * into d;
  alter table acc_documents disable trigger user; update acc_documents set created_at=(dt+time '09:00'+i%400*interval '1 minute') at time zone 'Asia/Jerusalem' where id=d.id; alter table acc_documents enable trigger user;
  if t='payment_request' and i%3=0 then update acc_documents set status='cancelled' where id=d.id; end if;
  if t='invoice' and i%7=0 then insert into acc_documents(client_id,doc_type,doc_date,contact_id,customer,lines,discount,vat_mode,linked_doc_id) values(b,'credit',dt,d.contact_id,d.customer,d.lines,d.discount,d.vat_mode,d.id);
  elsif t='invoice' and i%2=0 then insert into acc_documents(client_id,doc_type,doc_date,contact_id,customer,payments,linked_doc_id) values(b,'receipt',dt,d.contact_id,d.customer,jsonb_build_array(jsonb_build_object('method','transfer','amount',d.total,'date',dt,'ref','55'||i)),d.id); end if;
  if i%4=0 then select * into s from acc_contacts where client_id=b and kind='supplier' and code=25+(i/4)%10;
   insert into acc_expenses(client_id,exp_date,supplier_name,contact_id,category,total,vat_recognition_pct,no_vat,ref_number,paid,pay_method,pay_date,status) values(b,dt,s.name,s.id,cats[1+(i/4)%12],118+(i*29)%2000,case when cats[1+(i/4)%12]='6300' then 66.67 else 100 end,cats[1+(i/4)%12] in ('6700','6800'),(7000+i)::text,i%12<>0,'transfer',case when i%8=0 then least(dt+20,date '2026-12-31') end,'approved'); end if;
 end loop;
 for i in 1..11 loop insert into acc_journal(client_id,entry_date,ref,memo,lines) values(b,(date '2026-01-01'+i*interval '1 month'-interval '1 day')::date,i::text,'פחת חודשי','[{"account":"6960","debit":150,"credit":0},{"account":"1590","debit":0,"credit":150}]'); end loop;
 update acc_expenses set total=total+59 where id in (select id from acc_expenses where client_id=b order by ref_number limit 3);
 perform acc_journal_fix(id,'{"entry_date":"2026-03-31","ref":"3","memo":"פחת חודשי מתוקן","lines":[{"account":"6960","debit":180},{"account":"1590","credit":180}]}') from acc_journal where client_id=b and ref='3';
 for i in 1..12 loop insert into acc_documents(client_id,doc_type,doc_date,customer,lines,payments) values(a,'donation',make_date(2026,i,5),jsonb_build_object('name','תורם לדוגמה '||i),'[{"description":"תרומה","qty":1,"price":100}]','[{"method":"transfer","amount":100}]'); end loop;
end $$;
