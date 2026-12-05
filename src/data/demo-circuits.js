/*
 * MicroLab 3D — API anahtarı olmadan test için örnek deney föyleri.
 * Buradaki veriler yalnızca GİRDİ devreleridir; yerleşim motoru bunları özel
 * olarak tanımaz. Uygulama, demo seçildiğinde MicroLab.vision.normalize()
 * ile aynı hattan geçirir.
 */
(function (window) {
  'use strict';

  function svgData(svg) {
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  function sheet(title, subtitle, body) {
    return svgData(
      '<svg xmlns="http://www.w3.org/2000/svg" width="960" height="640" viewBox="0 0 960 640">' +
      '<defs><pattern id="g" width="24" height="24" patternUnits="userSpaceOnUse">' +
      '<path d="M24 0H0V24" fill="none" stroke="#173242" stroke-width="0.6" opacity=".55"/></pattern>' +
      '<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="#071722"/><stop offset="1" stop-color="#0d2733"/></linearGradient></defs>' +
      '<rect width="960" height="640" fill="url(#bg)"/><rect width="960" height="640" fill="url(#g)"/>' +
      '<rect x="24" y="24" width="912" height="592" rx="16" fill="none" stroke="#2bb8c4" stroke-opacity=".35"/>' +
      '<text x="56" y="76" fill="#e8fbff" font-family="Segoe UI,Arial" font-size="30" font-weight="700">' + title + '</text>' +
      '<text x="56" y="106" fill="#78b7c7" font-family="Segoe UI,Arial" font-size="16">' + subtitle + '</text>' +
      '<text x="904" y="70" fill="#2bb8c4" font-family="Consolas,monospace" font-size="13" text-anchor="end">MİKROİŞLEMCİLER LABORATUVARI</text>' +
      body +
      '<text x="56" y="588" fill="#6b9aa8" font-family="Segoe UI,Arial" font-size="14">Deney Föyü · Proteus ISIS şeması · Otomatik 3D breadboard dönüşümü</text>' +
      '</svg>'
    );
  }

  function chip(x, y, label) {
    var pins = '';
    for (var i = 0; i < 10; i++) {
      var py = y + 34 + i * 22;
      pins += '<line x1="' + (x - 18) + '" y1="' + py + '" x2="' + x + '" y2="' + py + '" stroke="#9fd8e2" stroke-width="2"/>';
      pins += '<line x1="' + (x + 120) + '" y1="' + py + '" x2="' + (x + 138) + '" y2="' + py + '" stroke="#9fd8e2" stroke-width="2"/>';
    }
    return '<rect x="' + x + '" y="' + y + '" width="120" height="266" rx="8" fill="#101d24" stroke="#9fd8e2" stroke-width="2"/>' +
      '<path d="M' + (x + 45) + ' ' + y + 'a15 15 0 0 0 30 0" fill="none" stroke="#9fd8e2" stroke-width="2"/>' +
      '<text x="' + (x + 60) + '" y="' + (y + 140) + '" fill="#e8fbff" font-family="Consolas,monospace" font-size="16" text-anchor="middle">' + label + '</text>' +
      '<text x="' + (x + 60) + '" y="' + (y + 162) + '" fill="#78b7c7" font-family="Consolas,monospace" font-size="12" text-anchor="middle">40-pin DIP</text>' + pins;
  }

  function wire(d, color) {
    return '<path d="' + d + '" fill="none" stroke="' + (color || '#59d6e6') + '" stroke-width="3" stroke-linecap="round"/>';
  }

  function res(x, y, label, value) {
    return '<g transform="translate(' + x + ',' + y + ')"><rect x="0" y="-9" width="56" height="18" rx="4" fill="#d9c7a3" stroke="#6b5638" stroke-width="1.5"/>' +
      '<line x1="-25" y1="0" x2="0" y2="0" stroke="#9fd8e2" stroke-width="3"/><line x1="56" y1="0" x2="81" y2="0" stroke="#9fd8e2" stroke-width="3"/>' +
      '<rect x="10" y="-9" width="6" height="18" fill="#b33"/><rect x="22" y="-9" width="6" height="18" fill="#b33"/><rect x="34" y="-9" width="6" height="18" fill="#6b4a19"/><rect x="46" y="-9" width="6" height="18" fill="#d4af37"/>' +
      '<text x="28" y="-18" fill="#e8fbff" font-family="Segoe UI,Arial" font-size="14" text-anchor="middle">' + label + '</text>' +
      '<text x="28" y="32" fill="#78b7c7" font-family="Consolas,monospace" font-size="13" text-anchor="middle">' + value + '</text></g>';
  }

  function led(x, y, label, color) {
    return '<g transform="translate(' + x + ',' + y + ')">' +
      '<circle r="18" fill="' + color + '" fill-opacity=".32" stroke="' + color + '" stroke-width="2.5"/>' +
      '<path d="M-7 -9 L-7 9 L9 0 Z" fill="' + color + '"/>' +
      '<line x1="-22" y1="0" x2="-7" y2="0" stroke="#9fd8e2" stroke-width="3"/><line x1="9" y1="0" x2="24" y2="0" stroke="#9fd8e2" stroke-width="3"/>' +
      '<path d="M14 -17 L24 -23 M18 -13 L28 -19" stroke="' + color + '" stroke-width="2"/>' +
      '<text x="0" y="-30" fill="#e8fbff" font-family="Segoe UI,Arial" font-size="13" text-anchor="middle">' + label + '</text></g>';
  }

  function button(x, y, label) {
    return '<g transform="translate(' + x + ',' + y + ')">' +
      '<circle r="22" fill="#243642" stroke="#9fd8e2" stroke-width="2"/>' +
      '<circle r="13" fill="#e05a4e" stroke="#ffb1a8" stroke-width="1.5"/>' +
      '<line x1="-38" y1="0" x2="-22" y2="0" stroke="#9fd8e2" stroke-width="3"/><line x1="22" y1="0" x2="38" y2="0" stroke="#9fd8e2" stroke-width="3"/>' +
      '<text x="0" y="-34" fill="#e8fbff" font-family="Segoe UI,Arial" font-size="13" text-anchor="middle">' + label + '</text></g>';
  }

  function lcd(x, y) {
    var pins = '';
    for (var i = 0; i < 16; i++) {
      var px = x + 23 + i * 14;
      pins += '<line x1="' + px + '" y1="' + (y + 92) + '" x2="' + px + '" y2="' + (y + 111) + '" stroke="#9fd8e2" stroke-width="2"/>';
    }
    return '<g transform="translate(' + x + ',' + y + ')">' +
      '<rect x="0" y="0" width="265" height="110" rx="8" fill="#15352f" stroke="#79e0a8" stroke-width="2"/>' +
      '<rect x="15" y="14" width="235" height="58" rx="3" fill="#59c98a" fill-opacity=".28" stroke="#79e0a8" stroke-opacity=".55"/>' +
      '<text x="30" y="42" fill="#a8ffd0" font-family="Consolas,monospace" font-size="17">Sicaklik: 24.5 C</text>' +
      '<text x="30" y="64" fill="#a8ffd0" font-family="Consolas,monospace" font-size="17">MicroLab 3D</text>' +
      '<text x="132" y="-9" fill="#e8fbff" font-family="Segoe UI,Arial" font-size="13" text-anchor="middle">LCD1 · 16x2</text>' + pins + '</g>';
  }

  var ledCircuit = {
    title: 'LED Yakma Deneyi',
    summary: 'PIC16F887 RB0 pininden 220Ω direnç üzerinden kırmızı LED yakılır.',
    confidence: 0.94,
    board: '830',
    code: [
      'void main() {',
      '  ANSEL = 0;',
      '  ANSELH = 0;',
      '  TRISB = 0x00;',
      '  PORTB = 0x00;',
      '',
      '  while (1) {',
      '    PORTB.B0 = 1;',
      '    Delay_ms(500);',
      '    PORTB.B0 = 0;',
      '    Delay_ms(500);',
      '  }',
      '}'
    ].join('\n'),
    components: [
      { id: 'U1', type: 'pic16f887', ref: 'U1', label: 'PIC16F887' },
      { id: 'R1', type: 'resistor', ref: 'R1', label: 'R1', value: '220', unit: 'ohm' },
      { id: 'D1', type: 'led', ref: 'D1', label: 'LED1', color: 'red' },
      { id: 'R2', type: 'resistor', ref: 'R2', label: 'R2', value: '220', unit: 'ohm' },
      { id: 'D2', type: 'led', ref: 'D2', label: 'PWR', color: 'green' }
    ],
    connections: [
      { from: { component: 'U1', pin: 'RB0' }, to: { component: 'R1', pin: '1' }, net: 'RB0_LED' },
      { from: { component: 'R1', pin: '2' }, to: { component: 'D1', pin: 'anode' } },
      { from: { component: 'D1', pin: 'cathode' }, to: { component: 'GND' }, net: 'GND' },
      { from: { component: '+5V' }, to: { component: 'R2', pin: '1' }, net: '+5V' },
      { from: { component: 'R2', pin: '2' }, to: { component: 'D2', pin: 'anode' } },
      { from: { component: 'D2', pin: 'cathode' }, to: { component: 'GND' }, net: 'GND' }
    ],
    notes: ['LED yönüne dikkat: uzun bacak anot (+) tarafıdır.', 'Direnç 220Ω olarak okundu.'],
    warnings: []
  };

  var buttonCircuit = {
    title: 'Buton ile LED Kontrolü',
    summary: 'RB0 girişine bağlı buton ve 10kΩ pull-down direnci; RB1 çıkışı LEDi sürer.',
    confidence: 0.9,
    board: '830',
    code: [
      'void main() {',
      '  ANSEL = 0;',
      '  ANSELH = 0;',
      '  TRISB = 0x01; // RB0 giris (buton), RB1 cikis (LED)',
      '  PORTB = 0x00;',
      '',
      '  while (1) {',
      '    if (PORTB.B0 == 1) {',
      '      PORTB.B1 = 1;',
      '    } else {',
      '      PORTB.B1 = 0;',
      '    }',
      '    Delay_ms(20);',
      '  }',
      '}'
    ].join('\n'),
    components: [
      { id: 'U1', type: 'pic16f887', ref: 'U1', label: 'PIC16F887' },
      { id: 'S1', type: 'button', ref: 'S1', label: 'BUTON1' },
      { id: 'R1', type: 'resistor', ref: 'R1', label: 'R1', value: '10k', unit: 'ohm' },
      { id: 'R2', type: 'resistor', ref: 'R2', label: 'R2', value: '220', unit: 'ohm' },
      { id: 'D1', type: 'led', ref: 'D1', label: 'LED1', color: 'green' }
    ],
    connections: [
      { from: { component: '+5V' }, to: { component: 'S1', pin: '1' }, net: '+5V' },
      { from: { component: 'S1', pin: '2' }, to: { component: 'U1', pin: 'RB0' }, net: 'BUTTON_RB0' },
      { from: { component: 'S1', pin: '2' }, to: { component: 'R1', pin: '1' }, net: 'BUTTON_RB0' },
      { from: { component: 'R1', pin: '2' }, to: { component: 'GND' }, net: 'GND' },
      { from: { component: 'U1', pin: 'RB1' }, to: { component: 'R2', pin: '1' }, net: 'RB1_LED' },
      { from: { component: 'R2', pin: '2' }, to: { component: 'D1', pin: 'anode' } },
      { from: { component: 'D1', pin: 'cathode' }, to: { component: 'GND' }, net: 'GND' }
    ],
    notes: ['Buton basıldığında RB0 lojik 1 okur.', '10kΩ direnç RB0 hattını GNDye çeker.'],
    warnings: []
  };

  var lcdCircuit = {
    title: '16x2 LCD Gösterge',
    summary: '4-bit modda 16x2 LCD; kontrast için 10kΩ potansiyometre, RB4-RB7 veri hatları.',
    confidence: 0.87,
    board: '830',
    code: [
      'sbit LCD_RS at RD0_bit;',
      'sbit LCD_EN at RD1_bit;',
      'sbit LCD_D4 at RB4_bit;',
      'sbit LCD_D5 at RB5_bit;',
      'sbit LCD_D6 at RB6_bit;',
      'sbit LCD_D7 at RB7_bit;',
      '',
      'sbit LCD_RS_Direction at TRISD0_bit;',
      'sbit LCD_EN_Direction at TRISD1_bit;',
      'sbit LCD_D4_Direction at TRISB4_bit;',
      'sbit LCD_D5_Direction at TRISB5_bit;',
      'sbit LCD_D6_Direction at TRISB6_bit;',
      'sbit LCD_D7_Direction at TRISB7_bit;',
      '',
      'void main() {',
      '  ANSEL = 0;',
      '  ANSELH = 0;',
      '',
      '  Lcd_Init();',
      '  Lcd_Cmd(_LCD_CLEAR);',
      '  Lcd_Cmd(_LCD_CURSOR_OFF);',
      '  Lcd_Out(1, 1, "MicroLab 3D");',
      '  Lcd_Out(2, 1, "PIC16F887 LCD");',
      '',
      '  while (1) {',
      '    Delay_ms(500);',
      '  }',
      '}'
    ].join('\n'),
    components: [
      { id: 'U1', type: 'pic16f887', ref: 'U1', label: 'PIC16F887' },
      { id: 'LCD1', type: 'lcd16x2', ref: 'LCD1', label: 'LCD 16x2' },
      { id: 'RV1', type: 'potentiometer', ref: 'RV1', label: 'RV1', value: '10k', unit: 'ohm' },
      { id: 'R1', type: 'resistor', ref: 'R1', label: 'R1', value: '220', unit: 'ohm' }
    ],
    connections: [
      { from: { component: 'LCD1', pin: '1' }, to: { component: 'GND' }, net: 'GND' },
      { from: { component: 'LCD1', pin: '2' }, to: { component: '+5V' }, net: '+5V' },
      { from: { component: 'LCD1', pin: '3' }, to: { component: 'RV1', pin: '2' }, net: 'LCD_VO' },
      { from: { component: 'RV1', pin: '1' }, to: { component: '+5V' }, net: '+5V' },
      { from: { component: 'RV1', pin: '3' }, to: { component: 'GND' }, net: 'GND' },
      { from: { component: 'LCD1', pin: '4' }, to: { component: 'U1', pin: 'RD0' }, net: 'LCD_RS' },
      { from: { component: 'LCD1', pin: '5' }, to: { component: 'GND' }, net: 'GND' },
      { from: { component: 'LCD1', pin: '6' }, to: { component: 'U1', pin: 'RD1' }, net: 'LCD_E' },
      { from: { component: 'LCD1', pin: '11' }, to: { component: 'U1', pin: 'RB4' }, net: 'LCD_D4' },
      { from: { component: 'LCD1', pin: '12' }, to: { component: 'U1', pin: 'RB5' }, net: 'LCD_D5' },
      { from: { component: 'LCD1', pin: '13' }, to: { component: 'U1', pin: 'RB6' }, net: 'LCD_D6' },
      { from: { component: 'LCD1', pin: '14' }, to: { component: 'U1', pin: 'RB7' }, net: 'LCD_D7' },
      { from: { component: '+5V' }, to: { component: 'R1', pin: '1' }, net: '+5V' },
      { from: { component: 'R1', pin: '2' }, to: { component: 'LCD1', pin: '15' }, net: 'LCD_A' },
      { from: { component: 'LCD1', pin: '16' }, to: { component: 'GND' }, net: 'GND' }
    ],
    notes: ['LCD 4-bit modda çalışıyor.', 'Kontrast potansiyometresi orta konumda olmalı.'],
    warnings: []
  };

  var dcMotorPwmCircuit = {
    title: 'DC Motor Hız Kontrolü (PWM + L293D)',
    summary: 'RV1 (RA0/AN0) potansiyometresi ile PWM1 (RC2/CCP1) ve L293D üzerinden DC motor hız kontrolü.',
    confidence: 0.95,
    board: '830',
    code: [
      'unsigned int motor_speed;',
      '',
      'void main() {',
      '  ANSEL = 1;',
      '  ANSELH = 0;',
      '  TRISC = 0;',
      '  ADC_Init();',
      '  PWM1_Init(1000);',
      '  PWM1_Start();',
      '',
      '  while (1) {',
      '    PORTC.F0 = 1;',
      '    PORTC.F1 = 0;',
      '    motor_speed = ADC_Read(0);',
      '    PWM1_Set_Duty(motor_speed >> 2);',
      '    delay_ms(50);',
      '  }',
      '}'
    ].join('\n'),
    components: [
      { id: 'U1', type: 'pic16f887', ref: 'U1', label: 'PIC16F887' },
      { id: 'U2', type: 'l293d', ref: 'U2', label: 'L293D' },
      { id: 'M1', type: 'dcmotor', ref: 'M1', label: 'M1' },
      { id: 'RV1', type: 'potentiometer', ref: 'RV1', label: 'RV1', value: '1k', unit: 'ohm' }
    ],
    connections: [
      { from: { component: 'U1', pin: 'RC0' }, to: { component: 'U2', pin: '2' }, net: 'RC0_IN1' },
      { from: { component: 'U1', pin: 'RC1' }, to: { component: 'U2', pin: '7' }, net: 'RC1_IN2' },
      { from: { component: 'U1', pin: 'RC2' }, to: { component: 'U2', pin: '1' }, net: 'PWM1_EN1' },
      { from: { component: 'U2', pin: '3' }, to: { component: 'M1', pin: '1' }, net: 'OUT1_M1' },
      { from: { component: 'U2', pin: '6' }, to: { component: 'M1', pin: '2' }, net: 'OUT2_M1' },
      { from: { component: 'RV1', pin: '1' }, to: { component: '+5V' }, net: '+5V' },
      { from: { component: 'RV1', pin: '3' }, to: { component: 'GND' }, net: 'GND' },
      { from: { component: 'RV1', pin: '2' }, to: { component: 'U1', pin: 'RA0' }, net: 'AN0_POT' },
      { from: { component: 'U2', pin: '4' }, to: { component: 'GND' }, net: 'GND' },
      { from: { component: 'U2', pin: '5' }, to: { component: 'GND' }, net: 'GND' },
      { from: { component: 'U2', pin: '12' }, to: { component: 'GND' }, net: 'GND' },
      { from: { component: 'U2', pin: '13' }, to: { component: 'GND' }, net: 'GND' },
      { from: { component: 'U2', pin: '8' }, to: { component: '+5V' }, net: '+5V' },
      { from: { component: 'U2', pin: '16' }, to: { component: '+5V' }, net: '+5V' },
      { from: { component: 'U1', pin: '11' }, to: { component: '+5V' }, net: '+5V' },
      { from: { component: 'U1', pin: '32' }, to: { component: '+5V' }, net: '+5V' },
      { from: { component: 'U1', pin: '12' }, to: { component: 'GND' }, net: 'GND' },
      { from: { component: 'U1', pin: '31' }, to: { component: 'GND' }, net: 'GND' }
    ],
    notes: [
      'RV1 (1kΩ) RA0/AN0 pininden 10-bit ADC okur; >> 2 ile 8-bit PWM duty üretilir.',
      'L293D EN1 pini RC2/CCP1 PWM çıkışından, yön kontrolü RC0/RC1 pinlerinden sürülür.'
    ],
    warnings: []
  };

  var stepMotorCircuit = {
    title: 'Step Motor Tam Adım Kontrolü (L293D)',
    summary: 'PORTD (RD0-RD3) ve L293D üzerinden 0x0C, 0x06, 0x03, 0x09 tam adım dizisi ile step motor sürüşü.',
    confidence: 0.95,
    board: '830',
    code: [
      'void main() {',
      '  trisd = 0;',
      '',
      '  while (1) {',
      '    portd = 0x0C;',
      '    delay_ms(500);',
      '    portd = 0x06;',
      '    delay_ms(500);',
      '    portd = 0x03;',
      '    delay_ms(500);',
      '    portd = 0x09;',
      '    delay_ms(500);',
      '  }',
      '}'
    ].join('\n'),
    components: [
      { id: 'U1', type: 'pic16f887', ref: 'U1', label: 'PIC16F887' },
      { id: 'U2', type: 'l293d', ref: 'U2', label: 'L293D' },
      { id: 'M1', type: 'stepmotor', ref: 'M1', label: 'M1' }
    ],
    connections: [
      { from: { component: 'U1', pin: 'RD0' }, to: { component: 'U2', pin: '2' }, net: 'RD0_IN1' },
      { from: { component: 'U1', pin: 'RD1' }, to: { component: 'U2', pin: '7' }, net: 'RD1_IN2' },
      { from: { component: 'U1', pin: 'RD2' }, to: { component: 'U2', pin: '10' }, net: 'RD2_IN3' },
      { from: { component: 'U1', pin: 'RD3' }, to: { component: 'U2', pin: '15' }, net: 'RD3_IN4' },
      { from: { component: 'U2', pin: '1' }, to: { component: '+5V' }, net: '+5V' },
      { from: { component: 'U2', pin: '9' }, to: { component: '+5V' }, net: '+5V' },
      { from: { component: 'U2', pin: '3' }, to: { component: 'M1', pin: 'A' }, net: 'OUT1_A' },
      { from: { component: 'U2', pin: '6' }, to: { component: 'M1', pin: 'B' }, net: 'OUT2_B' },
      { from: { component: 'U2', pin: '11' }, to: { component: 'M1', pin: 'C' }, net: 'OUT3_C' },
      { from: { component: 'U2', pin: '14' }, to: { component: 'M1', pin: 'D' }, net: 'OUT4_D' },
      { from: { component: 'U2', pin: '4' }, to: { component: 'GND' }, net: 'GND' },
      { from: { component: 'U2', pin: '5' }, to: { component: 'GND' }, net: 'GND' },
      { from: { component: 'U2', pin: '12' }, to: { component: 'GND' }, net: 'GND' },
      { from: { component: 'U2', pin: '13' }, to: { component: 'GND' }, net: 'GND' },
      { from: { component: 'U2', pin: '8' }, to: { component: '+5V' }, net: '+5V' },
      { from: { component: 'U2', pin: '16' }, to: { component: '+5V' }, net: '+5V' },
      { from: { component: 'U1', pin: '11' }, to: { component: '+5V' }, net: '+5V' },
      { from: { component: 'U1', pin: '32' }, to: { component: '+5V' }, net: '+5V' },
      { from: { component: 'U1', pin: '12' }, to: { component: 'GND' }, net: 'GND' },
      { from: { component: 'U1', pin: '31' }, to: { component: 'GND' }, net: 'GND' }
    ],
    notes: [
      'L293D EN1 ve EN2 pinleri +5V hattına bağlıdır.',
      'Tam adım dizisi: 0x0C → 0x06 → 0x03 → 0x09 (500 ms aralıkla).'
    ],
    warnings: []
  };

  var adcSevenSegCircuit = {
    title: '3-Bit ADC Çevrimi (7-Segment)',
    summary: 'RV1 (100kΩ, RA5/AN4) potansiyometresi ile ayarlanan 0-5V analog değer, 0-7 arası yuvarlanarak PORTD üzerindeki ortak katot 7-segment göstergede gösterilir.',
    confidence: 0.96,
    board: '830',
    code: [
      'const unsigned char seg7[8] = {',
      '  0x3F, 0x06, 0x5B, 0x4F,',
      '  0x66, 0x6D, 0x7D, 0x07',
      '};',
      'unsigned int adc_val;',
      'unsigned char digit;',
      '',
      'void main() {',
      '  ANSEL = 0x10;   // RA5 / AN4 analog giris',
      '  ANSELH = 0x00;',
      '  TRISA = 0x20;   // RA5 giris',
      '  TRISD = 0x00;   // PORTD cikis (7-segment a-g)',
      '  PORTD = 0x3F;   // Baslangic: 0',
      '  ADC_Init();',
      '',
      '  while (1) {',
      '    adc_val = ADC_Read(4);',
      '    digit = (adc_val * 7 + 511) / 1023;',
      '    if (digit > 7) digit = 7;',
      '    PORTD = seg7[digit];',
      '    Delay_ms(50);',
      '  }',
      '}'
    ].join('\n'),
    components: [
      { id: 'U1', type: 'pic16f887', ref: 'U1', label: 'PIC16F887' },
      { id: 'RV1', type: 'potentiometer', ref: 'RV1', label: 'RV1', value: '100k', unit: 'ohm' },
      { id: 'DS1', type: 'sevenseg', ref: 'DS1', label: '7-SEG (CC)', value: 'CC' },
      { id: 'R1', type: 'resistor', ref: 'R1', label: 'R1', value: '220', unit: 'ohm' }
    ],
    connections: [
      { from: { component: 'RV1', pin: '1' }, to: { component: '+5V' }, net: '+5V' },
      { from: { component: 'RV1', pin: '2' }, to: { component: 'U1', pin: 'RA5' }, net: 'AN4_POT' },
      { from: { component: 'RV1', pin: '3' }, to: { component: 'GND' }, net: 'GND' },
      { from: { component: 'U1', pin: 'RD0' }, to: { component: 'DS1', pin: 'a' }, net: 'RD0_SEG_A' },
      { from: { component: 'U1', pin: 'RD1' }, to: { component: 'DS1', pin: 'b' }, net: 'RD1_SEG_B' },
      { from: { component: 'U1', pin: 'RD2' }, to: { component: 'DS1', pin: 'c' }, net: 'RD2_SEG_C' },
      { from: { component: 'U1', pin: 'RD3' }, to: { component: 'DS1', pin: 'd' }, net: 'RD3_SEG_D' },
      { from: { component: 'U1', pin: 'RD4' }, to: { component: 'DS1', pin: 'e' }, net: 'RD4_SEG_E' },
      { from: { component: 'U1', pin: 'RD5' }, to: { component: 'DS1', pin: 'f' }, net: 'RD5_SEG_F' },
      { from: { component: 'U1', pin: 'RD6' }, to: { component: 'DS1', pin: 'g' }, net: 'RD6_SEG_G' },
      { from: { component: 'DS1', pin: 'com1' }, to: { component: 'R1', pin: '1' }, net: 'SEG_COM' },
      { from: { component: 'R1', pin: '2' }, to: { component: 'GND' }, net: 'GND' },
      { from: { component: 'U1', pin: '11' }, to: { component: '+5V' }, net: '+5V' },
      { from: { component: 'U1', pin: '32' }, to: { component: '+5V' }, net: '+5V' },
      { from: { component: 'U1', pin: '12' }, to: { component: 'GND' }, net: 'GND' },
      { from: { component: 'U1', pin: '31' }, to: { component: 'GND' }, net: 'GND' }
    ],
    notes: [
      'RV1 (100kΩ) potansiyometresi RA5/AN4 (Pin 7) üzerinden 0-5V analog giriş sağlar.',
      '0-1023 ADC değeri 0-7 aralığına yuvarlanarak PORTD (RD0-RD6) üzerinden ortak katot 7-segment göstergede gösterilir.',
      'Ortak katot pini 220Ω akım sınırlama direnci üzerinden GND hattına bağlıdır.'
    ],
    warnings: []
  };

  window.MicroLab = window.MicroLab || {};
  window.MicroLab.demoCircuits = [
    {
      id: 'led',
      name: 'LED Yakma',
      badge: 'Başlangıç',
      circuit: ledCircuit,
      image: sheet(
        'LED Yakma Deneyi',
        'RB0 → 220Ω → LED → GND · PIC16F887 @ 5V',
        wire('M440 330 H470 Q500 330 500 300 V250 H540', '#ff6b5e') +
        res(560, 250, 'R1', '220Ω') +
        wire('M641 250 H690', '#ff6b5e') +
        led(730, 250, 'LED1', '#ff5148') +
        wire('M754 250 H810 V470 H440', '#465a6b') +
        chip(380, 170, 'PIC16F887') +
        led(690, 430, 'PWR', '#58e08a') +
        res(540, 430, 'R2', '220Ω') +
        wire('M466 470 H515', '#ffcf5c') +
        wire('M440 300 V470 H440', '#ffcf5c') +
        '<text x="56" y="500" fill="#8fd7e4" font-family="Segoe UI,Arial" font-size="16">Açıklama: RB0 pinine seri 220Ω direnç ve kırmızı LED bağlanır.</text>' +
        '<text x="56" y="528" fill="#8fd7e4" font-family="Segoe UI,Arial" font-size="16">LEDin katodu GNDye, anodu direnç üzerinden RB0ya gider.</text>'
      )
    },
    {
      id: 'button',
      name: 'Butonlu LED',
      badge: 'Giriş / Çıkış',
      circuit: buttonCircuit,
      image: sheet(
        'Buton ile LED Kontrolü',
        'RB0 giriş · RB1 çıkış · 10kΩ pull-down',
        chip(360, 170, 'PIC16F887') +
        wire('M270 310 H200 V215 H145', '#ffcf5c') +
        button(110, 215, 'S1') +
        wire('M148 215 H250 V420 H325', '#59d6e6') +
        wire('M300 420 H250 V500', '#465a6b') +
        res(270, 500, 'R1', '10kΩ') +
        wire('M351 500 H420 V520 H460', '#465a6b') +
        wire('M466 330 H520', '#59d6e6') +
        res(560, 330, 'R2', '220Ω') +
        led(730, 330, 'LED1', '#58e08a') +
        wire('M754 330 H810 V500 H500', '#465a6b') +
        '<text x="56" y="560" fill="#8fd7e4" font-family="Segoe UI,Arial" font-size="16">Buton basıldığında RB0 = 1 olur; RB1 çıkışı yeşil LEDi yakar.</text>'
      )
    },
    {
      id: 'lcd',
      name: '16x2 LCD',
      badge: 'Orta Seviye',
      circuit: lcdCircuit,
      image: sheet(
        '16x2 LCD Gösterge Deneyi',
        '4-bit veri · RB4-RB7 · RD0/RD1 kontrol · 10kΩ kontrast',
        lcd(590, 150) +
        chip(280, 270, 'PIC16F887') +
        wire('M900 262 H650 V243', '#59d6e6') +
        wire('M900 396 H630 V243', '#465a6b') +
        wire('M860 243 H930 V340', '#59d6e6') +
        wire('M920 470 H560 V180 H400', '#ffcf5c') +
        '<g transform="translate(700,470)"><circle r="32" fill="#1d313c" stroke="#9fd8e2" stroke-width="2"/>' +
        '<circle r="24" fill="#2d4a58" stroke="#59d6e6" stroke-width="1.5"/><line x1="-17" y1="0" x2="17" y2="0" stroke="#e8fbff" stroke-width="3"/>' +
        '<text x="0" y="-45" fill="#e8fbff" font-family="Segoe UI,Arial" font-size="14" text-anchor="middle">RV1 10kΩ</text></g>' +
        '<text x="56" y="570" fill="#8fd7e4" font-family="Segoe UI,Arial" font-size="16">LCD kontrastı RV1 ile ayarlanır; veri hatları RB4-RB7 üzerinden 4-bit gider.</text>'
      )
    },
    {
      id: 'dcmotor',
      name: 'DC Motor PWM',
      badge: 'Motor / PWM',
      circuit: dcMotorPwmCircuit,
      image: sheet(
        'DC Motor Hız Kontrolü (PWM + L293D)',
        'RV1 (RA0/AN0) → ADC → PWM1 (RC2/CCP1) → L293D → M1',
        chip(240, 175, 'PIC16F887') +
        '<g transform="translate(115,310)"><circle r="28" fill="#1d313c" stroke="#9fd8e2" stroke-width="2"/>' +
        '<circle r="20" fill="#2d4a58" stroke="#59d6e6" stroke-width="1.5"/><line x1="-14" y1="0" x2="14" y2="0" stroke="#e8fbff" stroke-width="3"/>' +
        '<text x="0" y="-40" fill="#e8fbff" font-family="Segoe UI,Arial" font-size="13" text-anchor="middle">RV1 1kΩ</text></g>' +
        wire('M143 310 H222', '#ffcf5c') +
        wire('M378 245 H510', '#59d6e6') +
        wire('M378 275 H510', '#59d6e6') +
        wire('M378 305 H510', '#ff6b5e') +
        '<rect x="510" y="210" width="110" height="170" rx="8" fill="#101d24" stroke="#9fd8e2" stroke-width="2"/>' +
        '<text x="565" y="292" fill="#e8fbff" font-family="Consolas,monospace" font-size="16" text-anchor="middle">L293D</text>' +
        '<text x="565" y="314" fill="#78b7c7" font-family="Consolas,monospace" font-size="12" text-anchor="middle">16-pin DIP</text>' +
        wire('M620 265 H730', '#58e08a') +
        wire('M620 325 H730', '#58e08a') +
        '<g transform="translate(780,295)"><circle r="48" fill="#152834" stroke="#58e08a" stroke-width="2.5"/>' +
        '<text x="0" y="6" fill="#e8fbff" font-family="Consolas,monospace" font-size="20" font-weight="700" text-anchor="middle">M1</text>' +
        '<text x="0" y="-60" fill="#8fd7e4" font-family="Segoe UI,Arial" font-size="13" text-anchor="middle">DC MOTOR</text></g>' +
        '<text x="56" y="545" fill="#8fd7e4" font-family="Segoe UI,Arial" font-size="16">RC0/RC1 yön, RC2/CCP1 PWM1 (EN1) hız kontrolü; RV1 potansiyometresi RA0/AN0 pinindedir.</text>'
      )
    },
    {
      id: 'stepmotor',
      name: 'Step Motor',
      badge: 'Step Motor',
      circuit: stepMotorCircuit,
      image: sheet(
        'Step Motor Tam Adım Kontrolü (L293D)',
        'PORTD (RD0-RD3) → L293D (EN1=EN2=+5V) → M1 (A/B/C/D)',
        chip(210, 175, 'PIC16F887') +
        wire('M348 240 H490', '#59d6e6') +
        wire('M348 275 H490', '#59d6e6') +
        wire('M348 310 H490', '#59d6e6') +
        wire('M348 345 H490', '#59d6e6') +
        '<rect x="490" y="205" width="110" height="180" rx="8" fill="#101d24" stroke="#9fd8e2" stroke-width="2"/>' +
        '<text x="545" y="292" fill="#e8fbff" font-family="Consolas,monospace" font-size="16" text-anchor="middle">L293D</text>' +
        '<text x="545" y="314" fill="#78b7c7" font-family="Consolas,monospace" font-size="12" text-anchor="middle">EN1=EN2=5V</text>' +
        wire('M600 245 H730', '#ffcf5c') +
        wire('M600 280 H730', '#58e08a') +
        wire('M600 315 H730', '#ff6b5e') +
        wire('M600 350 H730', '#59d6e6') +
        '<g transform="translate(790,295)"><circle r="52" fill="#152834" stroke="#ffcf5c" stroke-width="2.5"/>' +
        '<text x="0" y="6" fill="#e8fbff" font-family="Consolas,monospace" font-size="18" font-weight="700" text-anchor="middle">STEP</text>' +
        '<text x="0" y="-64" fill="#8fd7e4" font-family="Segoe UI,Arial" font-size="13" text-anchor="middle">M1 (A, B, C, D)</text></g>' +
        '<text x="56" y="545" fill="#8fd7e4" font-family="Segoe UI,Arial" font-size="16">Tam adım dizisi: PORTD = 0x0C → 0x06 → 0x03 → 0x09 (500 ms).</text>'
      )
    },
    {
      id: 'adc7seg',
      name: '3-Bit ADC (7-Seg)',
      badge: 'ADC / 7-Seg',
      circuit: adcSevenSegCircuit,
      image: sheet(
        '3-Bit ADC Çevrimi (7-Segment)',
        'RV1 (100kΩ, RA5/AN4) → 0-7 Yuvarlama → PORTD (RD0-RD6) → 7-Segment (CC)',
        chip(280, 175, 'PIC16F887') +
        '<g transform="translate(135,300)"><circle r="30" fill="#1d313c" stroke="#9fd8e2" stroke-width="2"/>' +
        '<circle r="21" fill="#2d4a58" stroke="#59d6e6" stroke-width="1.5"/><line x1="-15" y1="0" x2="15" y2="0" stroke="#e8fbff" stroke-width="3"/>' +
        '<text x="0" y="-42" fill="#e8fbff" font-family="Segoe UI,Arial" font-size="13" text-anchor="middle">RV1 100kΩ</text></g>' +
        wire('M165 300 H262', '#ffcf5c') +
        wire('M418 235 H565', '#59d6e6') +
        wire('M418 260 H565', '#59d6e6') +
        wire('M418 285 H565', '#59d6e6') +
        wire('M418 310 H565', '#59d6e6') +
        wire('M418 335 H565', '#59d6e6') +
        wire('M418 360 H565', '#59d6e6') +
        wire('M418 385 H565', '#59d6e6') +
        '<g transform="translate(565,195)">' +
        '<rect x="0" y="0" width="136" height="216" rx="10" fill="#111a20" stroke="#9fd8e2" stroke-width="2"/>' +
        '<path d="M36 30 H100 M106 38 V96 M106 116 V174 M36 182 H100 M30 116 V174 M30 38 V96" fill="none" stroke="#ff5148" stroke-width="10" stroke-linecap="round"/>' +
        '<path d="M36 106 H100" fill="none" stroke="#ff5148" stroke-width="10" stroke-linecap="round" opacity=".25"/>' +
        '<circle cx="118" cy="184" r="5" fill="#ff5148" opacity=".3"/>' +
        '<text x="68" y="-12" fill="#e8fbff" font-family="Segoe UI,Arial" font-size="13" text-anchor="middle">DS1 · 7-SEG (CC)</text></g>' +
        wire('M633 411 V475 H730', '#465a6b') +
        res(755, 475, 'R1', '220Ω') +
        '<text x="56" y="545" fill="#8fd7e4" font-family="Segoe UI,Arial" font-size="16">0-5V analog giriş (RA5/AN4) 0-7 arası sayıya yuvarlanıp 7-segment göstergede görüntülenir.</text>'
      )
    }
  ];
})(window);
