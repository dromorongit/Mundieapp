-- Universities seeded from the Ghana Tertiary Education Commission (GTEC)
-- accredited institutions list. All entries below have status "Active"
-- on GTEC's institutions register under "Traditional University" and
-- "Public Technical University".
-- Source: https://gtec.edu.gh/institutions/?category=Traditional+University
--         https://gtec.edu.gh/institutions/?category=Public+Technical+University

CREATE TABLE universities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  location TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- One profile per user. Usernames are stored lowercase (enforced by the
-- lowercase check constraint) and unique, so uniqueness is case-insensitive.
CREATE TABLE profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  username TEXT NOT NULL,
  bio TEXT,
  university_id UUID REFERENCES universities(id) ON DELETE SET NULL,
  avatar_key TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  CONSTRAINT profiles_user_id_unique UNIQUE (user_id),
  CONSTRAINT profiles_username_unique UNIQUE (username),
  CONSTRAINT profiles_username_format CHECK (username ~ '^[a-zA-Z0-9_]{3,20}$'),
  CONSTRAINT profiles_username_lowercase CHECK (username = lower(username)),
  CONSTRAINT profiles_username_not_reserved CHECK (
    lower(username) NOT IN (
      'admin','administrator','root','support','me','api','www','info',
      'contact','help','login','logout','signup','signin','register',
      'profile','settings','feed','notifications','search','explore',
      'trending','verify','reset-password','change-password','health',
      'moderator','stats','null','undefined','true','false'
    )
  ),
  CONSTRAINT profiles_bio_max_length CHECK (bio IS NULL OR length(bio) <= 160)
);

INSERT INTO universities (name, location) VALUES
  ('Akenten Appiah-Menka University of Skills Training and Entrepreneurial Development','Kumasi'),
  ('C.K. Tedam University of Technology and Applied Sciences','Navrongo'),
  ('Ghana Communication Technology University','Tesano'),
  ('Ghana Institute of Management and Public Administration','Achimota'),
  ('Kwame Nkrumah University of Science and Technology','Kumasi'),
  ('S.D. Dombo University of Business and Integrated Development Studies','Wa'),
  ('University for Development Studies','Tamale'),
  ('University of Cape Coast','Cape Coast'),
  ('University of Education, Winneba','North Campus, Winneba'),
  ('University of Energy and Natural Resources','Sunyani'),
  ('University of Engineering and Agricultural Sciences','Bunso Junction, Eastern Region'),
  ('University of Environment and Sustainable Development','Somanya'),
  ('University of Ghana','Legon'),
  ('University of Health and Allied Science','Ho'),
  ('University of Media, Arts and Communication','No. 5 Alboran Street, South Legon-Accra'),
  ('University of Mines and Technology','Tarkwa'),
  ('University of Professional Studies, Accra','Legon'),
  ('Accra Technical University','P. O. Box GP 561, Barnes Road, Accra'),
  ('Bolgatanga Technical University','Bolgatanga'),
  ('Cape Coast Technical University','Cape Coast, Central Region'),
  ('Dr. Hilla Limann Technical University','Wa'),
  ('Ho Technical University','Ho'),
  ('Koforidua Technical University','Koforidua'),
  ('Kumasi Technical University','Amakom-Kumasi'),
  ('Sunyani Technical University','Sunyani'),
  ('Takoradi Technical University','Takoradi'),
  ('Tamale Technical University','Tamale');
