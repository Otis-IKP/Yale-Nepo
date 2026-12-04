// Tests never hit the network (section 16): everything external is mocked.
process.env.MOCK_EXTERNAL = "1";
process.env.APP_URL = "http://localhost:3000";
process.env.SESSION_SECRET = "test-secret-test-secret-test-secret-test";
process.env.CRON_SECRET = "test-cron-secret";
process.env.ADMIN_NETIDS = "admin1";
process.env.DEV_LOGIN_ENABLED = "1";
