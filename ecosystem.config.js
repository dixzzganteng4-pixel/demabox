module.exports = {
  apps: [{
    name: 'moviebox-app',
    script: './server.js',
    cwd: __dirname,
    instances: 1,
    exec_mode: 'fork',
    env: {
      NODE_ENV: 'production',
      PORT: '3104',
      HOST: '127.0.0.1',
      BASE_PATH: '/moviebox'
    }
  }]
};
