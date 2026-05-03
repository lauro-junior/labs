import app from './app';

const port = Number(process.env.PORT || 4000);

const start = async () => {
  try {
    await app.listen({ port, host: '0.0.0.0' });
    console.log(`Backend listening on http://localhost:${port}`);
  } catch (error) {
    app.log.error(error);
    process.exit(1);
  }
};

start();
