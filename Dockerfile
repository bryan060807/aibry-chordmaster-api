FROM node:20

WORKDIR /app

COPY aibry-chordmaster-api/package*.json ./
COPY aibry-chordmaster-api/node_modules ./node_modules
COPY aibry-chordmaster-api/server.js ./

EXPOSE 3002

CMD ["node", "server.js"]
