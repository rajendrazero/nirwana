Skema BCNF

Daftar isi:
- 26. Basis Data Standar BCNF
- Keputusan normalisasi
- Kamus tabel dan kunci
- Diagram relasi

# 26. Basis Data Standar BCNF

Sebuah tabel memenuhi BCNF bila setiap ketergantungan fungsional non-trivial X ke Y memiliki X sebagai superkey. Di bawah ini hanya kunci kandidat yang menentukan kolom lain. Skema sudah dijalankan di PostgreSQL; berkas lengkapnya NIRWANA_schema.sql.

## Keputusan normalisasi

| **Persoalan normalisasi**                                             | **Penyelesaian**                                  |
|-----------------------------------------------------------------------|---------------------------------------------------|
| Konten menyimpan tema dan subtema; subtema sudah menentukan tema      | Satu kolom topic_id; induk diturunkan dari topics |
| Suara menyimpan poll dan option_id; option_id menentukan poll         | Pilihan berkunci (poll_id, option_no)             |
| Balasan menyimpan induk dan sasaran; induk menentukan sasaran         | root_comments dan comment_replies dipisah         |
| Level operator menyimpan daftar izin dalam satu kolom (melanggar 1NF) | role_template_permissions                         |
| Kolom khusus event, kerjasama, laporan bercampur di contents          | Tabel detail per jenis                            |
| Isi log dan rantai hash menyatu sehingga tidak dapat dihapus          | audit_chain, audit_entries, audit_contexts        |

Asumsi: kode pos tidak ditentukan sepenuhnya oleh kelurahan, sehingga disimpan di alamat. Aturan yang melintasi tabel dijaga trigger: jenis detail konten, komentar tepat satu tempat, izin terkunci, suara tidak berubah, dan admin tidak terhapus. Uji pada PostgreSQL menolak semua pelanggaran tersebut, dan penghapusan akun uji membersihkan konten, suara, komentar, serta balasannya.

Skema final terdiri atas 57 tabel. Tabel layanan pendukung (statistik baca, kebijakan dan persetujuannya, ekspor data, kunci idempoten, batas laju, dan antrean email) berkunci tunggal atau majemuk, dan setiap kolom lain bergantung hanya pada kunci tersebut.

## Kamus tabel dan kunci

| **Tabel**                 | **Kolom**                                                                                                 | **Kunci kandidat**                                        | **Relasi**                                                                     |
|---------------------------|-----------------------------------------------------------------------------------------------------------|-----------------------------------------------------------|--------------------------------------------------------------------------------|
| users                     | id, username, email, password_hash, display_name, bio, birth_date, status, is_admin, created_at           | (id); (username); (email); indeks unik is_admin (parsial) | \-                                                                             |
| user_settings             | user_id, theme, locale, font_size                                                                         | (user_id)                                                 | user_id ke users                                                               |
| guardian_consents         | user_id, guardian_name, guardian_email, verified_at                                                       | (user_id)                                                 | user_id ke users                                                               |
| sessions                  | token_hash, user_id, device, created_at, expires_at                                                       | (token_hash)                                              | user_id ke users                                                               |
| auth_tokens               | token_hash, user_id, purpose, expires_at, used_at                                                         | (token_hash)                                              | user_id ke users                                                               |
| user_totp                 | user_id, secret_enc, enabled_at                                                                           | (user_id)                                                 | user_id ke users                                                               |
| recovery_codes            | user_id, code_hash, used_at                                                                               | (user_id, code_hash)                                      | user_id ke users                                                               |
| user_keys                 | user_id, wrapped_key, recovery_wrapped_key                                                                | (user_id)                                                 | user_id ke users                                                               |
| reserved_usernames        | username, release_at                                                                                      | (username)                                                | \-                                                                             |
| permissions               | code, module, name_id, name_en, is_default, lock_state                                                    | (code)                                                    | \-                                                                             |
| user_permissions          | user_id, code                                                                                             | (user_id, code)                                           | user_id ke users; code ke permissions                                          |
| role_templates            | id, name                                                                                                  | (id); (name)                                              | \-                                                                             |
| role_template_permissions | role_id, code                                                                                             | (role_id, code)                                           | role_id ke role_templates; code ke permissions                                 |
| user_roles                | user_id, role_id                                                                                          | (user_id, role_id)                                        | user_id ke users; role_id ke role_templates                                    |
| memberships               | user_id, consented_at, consent_version, withdrawn_at                                                      | (user_id, consented_at); indeks unik user_id (parsial)    | user_id ke users                                                               |
| regions                   | code, name, parent_code                                                                                   | (code)                                                    | parent_code ke regions                                                         |
| addresses                 | user_id, region_code, postal_code, street_enc, rt_enc, rw_enc, landmark_enc, lat_enc, lng_enc, updated_at | (user_id)                                                 | user_id ke users; region_code ke regions                                       |
| topics                    | id, parent_id, name_id, name_en                                                                           | (id); (name_id)                                           | parent_id ke topics                                                            |
| topic_scopes              | topic_id, kind                                                                                            | (topic_id, kind)                                          | topic_id ke topics                                                             |
| contents                  | id, owner_id, kind, status, created_at, published_at                                                      | (id)                                                      | owner_id ke users                                                              |
| content_topics            | content_id, topic_id                                                                                      | (content_id)                                              | content_id ke contents; topic_id ke topics                                     |
| content_drafts            | content_id, part_no, version, ciphertext, iv, updated_at                                                  | (content_id, part_no)                                     | content_id ke contents                                                         |
| content_revisions         | content_id, revision_no, title, summary, body, state, submitted_at                                        | (content_id, revision_no)                                 | content_id ke contents                                                         |
| reviews                   | content_id, revision_no, reviewer_id, approved, reason, decided_at                                        | (content_id, revision_no)                                 | reviewer_id ke users; content_id, revision_no ke content_revisions             |
| content_sources           | content_id, revision_no, url                                                                              | (content_id, revision_no, url)                            | content_id, revision_no ke content_revisions                                   |
| work_details              | content_id, work_type, content_warning                                                                    | (content_id)                                              | content_id ke contents                                                         |
| chapters                  | content_id, chapter_no                                                                                    | (content_id, chapter_no)                                  | content_id ke work_details                                                     |
| chapter_revisions         | content_id, chapter_no, revision_no, title, body, state                                                   | (content_id, chapter_no, revision_no)                     | content_id, chapter_no ke chapters                                             |
| chapter_reviews           | content_id, chapter_no, revision_no, reviewer_id, approved, reason, decided_at                            | (content_id, chapter_no, revision_no)                     | reviewer_id ke users; content_id, chapter_no, revision_no ke chapter_revisions |
| event_details             | content_id, starts_at, ends_at, mode, location, online_url                                                | (content_id)                                              | content_id ke contents                                                         |
| collab_details            | content_id, collab_type, organizer, public_contact, valid_until                                           | (content_id)                                              | content_id ke contents                                                         |
| report_details            | content_id, event_id, activity_date                                                                       | (content_id)                                              | content_id ke contents; event_id ke event_details                              |
| files                     | id, owner_id, path, mime, size_bytes                                                                      | (id); (path)                                              | owner_id ke users                                                              |
| upload_deletions          | id, path, created_at                                                                                      | (id); (path)                                     | Antrean penghapusan fisik berkas setelah metadata akun dihapus                  |
| content_files             | content_id, file_id, role, alt_text                                                                       | (content_id, file_id)                            | content_id ke contents; file_id ke files                                       |
| user_avatars              | user_id, file_id                                                                                          | (user_id); (file_id)                                      | user_id ke users; file_id ke files                                             |
| poll_details              | content_id, description, ends_at                                                                          | (content_id)                                              | content_id ke contents                                                         |
| poll_options              | poll_id, option_no, label                                                                                 | (poll_id, option_no); (poll_id, label)                    | poll_id ke poll_details                                                        |
| votes                     | poll_id, user_id, option_no                                                                               | (poll_id, user_id)                                        | user_id ke users; poll_id, option_no ke poll_options                           |
| comments                  | id, author_id, body, created_at                                                                           | (id)                                                      | author_id ke users                                                             |
| root_comments             | comment_id, content_id                                                                                    | (comment_id)                                              | comment_id ke comments; content_id ke contents                                 |
| comment_replies           | comment_id, parent_id                                                                                     | (comment_id)                                              | comment_id ke comments; parent_id ke root_comments                             |
| content_reports           | content_id, reporter_id, reason, note, status                                                             | (content_id, reporter_id)                                 | content_id ke contents; reporter_id ke users                                   |
| comment_reports           | comment_id, reporter_id, reason, note, status                                                             | (comment_id, reporter_id)                                 | comment_id ke comments; reporter_id ke users                                   |
| content_moderations       | content_id, decided_at, moderator_id, action, reason                                                      | (content_id, decided_at)                                  | content_id ke contents; moderator_id ke users                                  |
| actor_identities          | actor_ref, user_id                                                                                        | (actor_ref); (user_id)                                    | user_id ke users                                                               |
| deleted_actors            | actor_ref, deleted_at                                                                                     | (actor_ref)                                               | \-                                                                             |
| actions                   | code, category                                                                                            | (code)                                                    | \-                                                                             |
| audit_chain               | seq, entry_hash, prev_hash                                                                                | (seq); (entry_hash); (prev_hash)                          | \-                                                                             |
| audit_entries             | seq, at, actor_ref, action_code, target_type, target_id, success                                          | (seq)                                                     | seq ke audit_chain; action_code ke actions                                     |
| audit_contexts            | seq, ip, device                                                                                           | (seq)                                                     | seq ke audit_entries                                                           |
| content_stats             | content_id, view_count                                                                                    | (content_id)                                              | content_id ke contents                                                         |
| policies                  | code, version, locale, body, published_at                                                                 | (code, version, locale)                                   | \-                                                                             |
| policy_acceptances        | user_id, code, version, accepted_at                                                                       | (user_id, code, version)                                  | user_id ke users                                                               |
| data_exports              | token_hash, user_id, path, expires_at                                                                     | (token_hash); (path)                                      | user_id ke users                                                               |
| idempotency_keys          | user_id, key, response, created_at                                                                        | (user_id, key)                                            | user_id ke users                                                               |
| rate_limits               | bucket, window_start, hits                                                                                | (bucket, window_start)                                    | \-                                                                             |
| email_jobs                | id, recipient, template, payload, attempts, sent_at                                                       | (id)                                                      | \-                                                                             |

## Diagram relasi

![gambar](media/image42.png)

*Gambar 40. ERD Akun dan izin (kolom tebal: kunci utama)*

![gambar](media/image43.png)

*Gambar 41. ERD Anggota, tema, dan berkas (kolom tebal: kunci utama)*

![gambar](media/image44.png)

*Gambar 42. ERD Konten (kolom tebal: kunci utama)*

![gambar](media/image45.png)

*Gambar 43. ERD Voting dan interaksi (kolom tebal: kunci utama)*

![gambar](media/image46.png)

*Gambar 44. ERD Log (kolom tebal: kunci utama)*
