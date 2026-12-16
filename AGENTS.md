# Project conventions

- This is a photo-and-greeting Christmas tree mini program, not an e-commerce project.
- Prioritize polished UI, mobile usability, and light deployment.
- Use uni-app / Vue 3 for the frontend and Go / Gin for the backend. Production persistence is MySQL; Redis is a read cache.
- Keep downloaded tools, dependencies, package caches, build caches, temporary setup files, and generated artifacts inside this project. Use `.deps/` for tools and caches. Do not install new project dependencies globally or on C:.
- Keep all existing personal photographs private. Only publish selected photos when the product user explicitly chooses the share action.
- Keep production deployment to the Go application, MySQL, and Redis. Do not add extra infrastructure without a concrete need.
- Current milestone: run and validate the demo locally for the user's review. Cloud deployment comes after that review.
