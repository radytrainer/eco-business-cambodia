// e2e tests run against a separate database (eco_business_test) so dev data is untouched.
process.env.NODE_ENV = 'test';
if (process.env.DATABASE_URL) process.env.DATABASE_URL = process.env.DATABASE_URL.replace(/\/eco_business(\?|$)/, '/eco_business_test$1');
// …and a separate Redis logical database.
if (process.env.REDIS_URL) process.env.REDIS_URL = process.env.REDIS_URL.replace(/\/\d*$/, '') + '/1';
