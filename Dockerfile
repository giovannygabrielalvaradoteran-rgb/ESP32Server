FROM node:20-bookworm

ENV DEBIAN_FRONTEND=noninteractive
ENV ARDUINO_DIRECTORIES_DATA=/opt/arduino
ENV ARDUINO_DIRECTORIES_DOWNLOADS=/tmp/arduino-downloads
ENV ARDUINO_DIRECTORIES_USER=/opt/arduino-user

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    ca-certificates \
    git \
    python3 \
    python3-serial \
    && rm -rf /var/lib/apt/lists/*

RUN curl -fsSL https://raw.githubusercontent.com/arduino/arduino-cli/master/install.sh | BINDIR=/usr/local/bin sh

RUN arduino-cli config init \
    && arduino-cli config set board_manager.additional_urls https://raw.githubusercontent.com/espressif/arduino-esp32/gh-pages/package_esp32_index.json \
    && arduino-cli core update-index \
    && arduino-cli core install esp32:esp32

RUN arduino-cli lib update-index \
    && arduino-cli lib install "ESP32Servo" \
    && arduino-cli lib install "DHT sensor library" "Adafruit Unified Sensor" \
    && arduino-cli lib install "Adafruit BMP280 Library" \
    && arduino-cli lib install "Adafruit GFX Library" "Adafruit SSD1306" \
    && arduino-cli lib install "LiquidCrystal I2C" \
    && arduino-cli lib install "Adafruit NeoPixel" \
    && arduino-cli lib install "Adafruit VL53L0X" \
    && arduino-cli lib install "MFRC522"

WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev
COPY server.js ./

ENV PORT=3000
EXPOSE 3000

CMD ["node", "server.js"]
