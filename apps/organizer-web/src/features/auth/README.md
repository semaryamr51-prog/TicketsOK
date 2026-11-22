# Auth UI (Member 1)
The application shell includes register/login screens that call the real shared backend. There is no mock-login bypass.
When M2/M3 builds module pages, preserve role separation. M1 can refactor this page into reusable auth components later.
Do not treat sessionStorage as production-grade token storage: move to a hardened session strategy before production deployment.
