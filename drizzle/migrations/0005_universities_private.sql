-- Private universities and university colleges accredited by the Ghana
-- Tertiary Education Commission (GTEC). Appended to the universities table
-- seeded in 0003_profiles_universities.sql (public traditional and public
-- technical universities). Entries below are GTEC-accredited chartered
-- private universities and university colleges.
-- Source: GTEC institutions register
--         https://gtec.edu.gh/institutions/?category=Private+University
--         https://gtec.edu.gh/institutions/?category=University+College

INSERT INTO universities (name, location) VALUES
  ('Academic City University','Accra'),
  ('Accra Metropolitan University','Accra'),
  ('African University of Communication and Business','Accra'),
  ('Akrofi-Christaller Institute of Theology, Mission and Culture','Akropong'),
  ('All Nations University','Koforidua'),
  ('Ashesi University','Berekuso'),
  ('Catholic University','Fiapre-Sunyani'),
  ('Central University','Tema'),
  ('Christian Service University','Kumasi'),
  ('Ensign Global University','Kpong'),
  ('Entrance University of Health Sciences','Spintex Road, Accra'),
  ('Family Health University','Teshie, Accra'),
  ('Garden City University','Kumasi'),
  ('Heritage Christian University','Amasaman, Accra'),
  ('KAAF University','Fetteh Kakraba & Darkuman'),
  ('KNUTSFORD University','East Legon & Kumasi'),
  ('Methodist University','Accra'),
  ('NiBS University','South Legon, Accra'),
  ('Pentecost University','Sowutuom, Accra'),
  ('Presbyterian University','Abetifi'),
  ('Thrivus University for Biomedical Science and Technology','Lashibi, Accra'),
  ('Trinity Theological Seminary','East Legon, Accra'),
  ('University of Gold Coast','Spintex, Accra'),
  ('Valley View University','Oyibi, Accra');
