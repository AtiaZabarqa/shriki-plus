-- invented people and businesses only. The ID numbers pass the check digit but were made up for the test
insert into auth.users(id,email) values('00000000-0000-0000-0000-0000000000a1','office@example.test'),('00000000-0000-0000-0000-0000000000b1','biz@example.test'),('00000000-0000-0000-0000-0000000000c1','other@example.test');
insert into public.profiles(id,email,full_name,role) values('00000000-0000-0000-0000-0000000000a1','office@example.test','משרד לדוגמה','admin'),('00000000-0000-0000-0000-0000000000b1','biz@example.test','בעל עסק','client'),('00000000-0000-0000-0000-0000000000c1','other@example.test','עסק אחר','client');
insert into public.clients(id,user_id,full_name,business_name,business_type,business_id,address,office_access) values
('10000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-0000000000b1','א','חברה לדוגמה בע"מ','חברה','512345679','הדוגמה 1, באר שבע',true),
('10000000-0000-0000-0000-00000000000b',null,'ב','עסק שני לדוגמה','עוסק מורשה','123456782','הדוגמה 2',true),
('10000000-0000-0000-0000-00000000000c','00000000-0000-0000-0000-0000000000c1','ג','עסק ללא הרשאה','עוסק מורשה','000000026','הדוגמה 3',false);
