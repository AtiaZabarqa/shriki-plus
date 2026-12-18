# Server functions (copied from the live project, read-only)
| function | requires sign-in (verify_jwt) | live version |
|---|---|---|
| annual-upload | false | 2 |
| fee-reminders | true | 1 |
| read-106 | true | 2 |
| upay-pay | false | 2 |
| sign-doc | false | 2 |
| sumit | true | 2 |
| sumit-enroll | false | 3 |
| form-template | true | 1 |
Secrets they read are set in Supabase, never stored here: ANTHROPIC_API_KEY ANTHROPIC_MODEL SUPABASE_ANON_KEY SUPABASE_SERVICE_ROLE_KEY SUPABASE_URL 
