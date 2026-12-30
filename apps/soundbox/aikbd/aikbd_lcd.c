#include "app_config.h"
#include "system/includes.h"
#include "asm/gpio.h"
#include "asm/br25.h"
#include "aikbd.h"

/*
 * ST7735 128x128，4 线 SPI。原理图：
 *   SCK=PB7  MOSI=PB6  CS=PB4  DC=PC5  RST=PC4
 *   电源由 PB5→AO3401A 高边开关，和 RGB 灯共电。
 * 硬件 SPI2 的时钟和数据脚与这块屏相反，所以这里用 IO 模拟。
 * 128 的窗口在更大的显存里，起始点不对时改这两个偏移。
 */
#define LCD_SCK     IO_PORTB_07
#define LCD_MOSI    IO_PORTB_06
#define LCD_CS      IO_PORTB_04
#define LCD_DC      IO_PORTC_05
#define LCD_RST     IO_PORTC_04
#define LCD_XOFF    2
#define LCD_YOFF    32
#define LCD_W       128
#define LCD_H       128

/* 面板按 RGB565 直接输出。一般读数用暖白，剩余量用浅金，警示另用橙色。 */
#define COL_BG      0x0000
#define COL_INK     0xFFDE
#define COL_LABEL   0xBE19
#define COL_DIM     0x7BD0
#define COL_BT      0x7E1E
#define COL_TRACK   0x2125
#define COL_GOLD    0xEE10
#define COL_AMBER   0xFD8C
#define COL_LOW     0xFC6D
#define COL_LIVE    0x8EB9

extern void delay_2ms(int cnt);
extern void clr_wdt(void);

static void pin_out(u32 pin, int val)
{
    gpio_set_die(pin, 1);
    gpio_set_pull_up(pin, 0);
    gpio_set_pull_down(pin, 0);
    gpio_direction_output(pin, val);
}

/* 只动这几位。PB1 是电源键采样，方向保持输入，这里不改 DIR。 */
#define LCD_B_CS    (1u << 4)
#define LCD_B_RAIL  (1u << 5)
#define LCD_B_MOSI  (1u << 6)
#define LCD_B_SCK   (1u << 7)
#define LCD_C_DC    (1u << 5)

static void cs_lvl(u8 high)
{
    if (high) {
        JL_PORTB->OUT |= LCD_B_CS;
    } else {
        JL_PORTB->OUT &= ~LCD_B_CS;
    }
}

static void dc_lvl(u8 high)
{
    if (high) {
        JL_PORTC->OUT |= LCD_C_DC;
    } else {
        JL_PORTC->OUT &= ~LCD_C_DC;
    }
}

static void spi_byte(u8 val)
{
    u8 i;
    u32 out;
    u32 bit;

    /* PB5 是背光开关，低电平才亮。整口写入时必须留在低电平，不能把休眠前的高电平写回去。 */
    out = JL_PORTB->OUT & ~(LCD_B_MOSI | LCD_B_SCK | LCD_B_RAIL);
    for (i = 0; i < 8; i++) {
        bit = (val & 0x80) ? LCD_B_MOSI : 0;
        JL_PORTB->OUT = out | bit;
        JL_PORTB->OUT = out | bit | LCD_B_SCK;
        JL_PORTB->OUT = out | bit;
        val <<= 1;
    }
}

static void lcd_cmd(u8 cmd)
{
    cs_lvl(0);
    dc_lvl(0);
    spi_byte(cmd);
    cs_lvl(1);
}

static void lcd_dat(u8 dat)
{
    cs_lvl(0);
    dc_lvl(1);
    spi_byte(dat);
    cs_lvl(1);
}

static void lcd_pix(u16 color);

static void lcd_fill_gram_row(u16 gram_y)
{
    u16 x0 = LCD_XOFF;
    u16 x1 = (u16)(LCD_XOFF + LCD_W - 1);
    u16 n = LCD_W;

    lcd_cmd(0x2A);
    lcd_dat(x0 >> 8);
    lcd_dat(x0 & 0xFF);
    lcd_dat(x1 >> 8);
    lcd_dat(x1 & 0xFF);
    lcd_cmd(0x2B);
    lcd_dat(gram_y >> 8);
    lcd_dat(gram_y & 0xFF);
    lcd_dat(gram_y >> 8);
    lcd_dat(gram_y & 0xFF);
    lcd_cmd(0x2C);
    cs_lvl(0);
    dc_lvl(1);
    while (n--) {
        lcd_pix(COL_BG);
    }
    cs_lvl(1);
}

static void lcd_window(u16 x, u16 y, u16 w, u16 h)
{
    u16 x0 = (u16)(x + LCD_XOFF);
    u16 y0 = (u16)(y + LCD_YOFF);
    u16 x1 = (u16)(x0 + w - 1);
    u16 y1 = (u16)(y0 + h - 1);

    lcd_cmd(0x2A);
    lcd_dat(x0 >> 8);
    lcd_dat(x0 & 0xFF);
    lcd_dat(x1 >> 8);
    lcd_dat(x1 & 0xFF);
    lcd_cmd(0x2B);
    lcd_dat(y0 >> 8);
    lcd_dat(y0 & 0xFF);
    lcd_dat(y1 >> 8);
    lcd_dat(y1 & 0xFF);
    lcd_cmd(0x2C);
}

static void lcd_fill(u16 x, u16 y, u16 w, u16 h, u16 color)
{
    u32 n = (u32)w * h;

    if (!w || !h) {
        return;
    }
    lcd_window(x, y, w, h);
    cs_lvl(0);
    dc_lvl(1);
    while (n--) {
        if ((n & 0x3ff) == 0) {
            clr_wdt();
        }
        spi_byte(color >> 8);
        spi_byte(color & 0xFF);
    }
    cs_lvl(1);
}

static void lcd_pix(u16 color)
{
    spi_byte(color >> 8);
    spi_byte(color & 0xFF);
}

static void lcd_hw_init(void)
{
    pin_out(LCD_SCK, 0);
    pin_out(LCD_MOSI, 0);
    pin_out(LCD_CS, 1);
    pin_out(LCD_DC, 1);
    pin_out(LCD_RST, 0);
    delay_2ms(10);
    gpio_set_output_value(LCD_RST, 1);
    delay_2ms(60);
    /* 刚上电时列偏移还没锁住，第一帧会比预览偏右。软件复位后再发初始化。 */
    lcd_cmd(0x01);
    delay_2ms(60);

    lcd_cmd(0x11);
    delay_2ms(60);
    lcd_cmd(0xB1);
    lcd_dat(0x01);
    lcd_dat(0x2C);
    lcd_dat(0x2D);
    lcd_cmd(0xB2);
    lcd_dat(0x01);
    lcd_dat(0x2C);
    lcd_dat(0x2D);
    lcd_cmd(0xB3);
    lcd_dat(0x01);
    lcd_dat(0x2C);
    lcd_dat(0x2D);
    lcd_dat(0x01);
    lcd_dat(0x2C);
    lcd_dat(0x2D);
    lcd_cmd(0xB4);
    lcd_dat(0x07);
    lcd_cmd(0xC0);
    lcd_dat(0xA2);
    lcd_dat(0x02);
    lcd_dat(0x84);
    lcd_cmd(0xC1);
    lcd_dat(0xC5);
    lcd_cmd(0xC2);
    lcd_dat(0x0A);
    lcd_dat(0x00);
    lcd_cmd(0xC3);
    lcd_dat(0x8A);
    lcd_dat(0x2A);
    lcd_cmd(0xC4);
    lcd_dat(0x8A);
    lcd_dat(0xEE);
    lcd_cmd(0xC5);
    lcd_dat(0x0E);
    lcd_cmd(0x36);
    lcd_dat(0xC8);
    lcd_cmd(0x3A);
    lcd_dat(0x05);
    lcd_cmd(0xE0);
    lcd_dat(0x02);
    lcd_dat(0x1C);
    lcd_dat(0x07);
    lcd_dat(0x12);
    lcd_dat(0x37);
    lcd_dat(0x32);
    lcd_dat(0x29);
    lcd_dat(0x2D);
    lcd_dat(0x29);
    lcd_dat(0x25);
    lcd_dat(0x2B);
    lcd_dat(0x39);
    lcd_dat(0x00);
    lcd_dat(0x01);
    lcd_dat(0x03);
    lcd_dat(0x10);
    lcd_cmd(0xE1);
    lcd_dat(0x03);
    lcd_dat(0x1D);
    lcd_dat(0x07);
    lcd_dat(0x06);
    lcd_dat(0x2E);
    lcd_dat(0x2C);
    lcd_dat(0x29);
    lcd_dat(0x2D);
    lcd_dat(0x2E);
    lcd_dat(0x2E);
    lcd_dat(0x37);
    lcd_dat(0x3F);
    lcd_dat(0x00);
    lcd_dat(0x00);
    lcd_dat(0x02);
    lcd_dat(0x10);
    lcd_cmd(0x21);
    lcd_cmd(0x29);
    delay_2ms(10);
    lcd_cmd(0x36);
    lcd_dat(0xC8);
}

#include "aikbd_ui.inc"

static void draw_bg(void)
{
    lcd_fill(0, 0, LCD_W, LCD_H, COL_BG);
}

/*
 * PA4 外部分压 100k/100k，脚上是电芯的一半。返回值单位 0.01V。
 * 3.30V 为空，4.20V 为满。插 USB 时 VSYS 约 4.7V，电芯仍从 PA4 读。
 */
static u16 cell_cv(void)
{
    static u16 avg;
    u32 mv = adc_get_voltage(AD_CH_PA4);
    u16 cv = (u16)(mv / 5);

    if (!avg) {
        avg = cv;
    } else {
        avg = (u16)((avg * 3 + cv) / 4);
    }
    return avg;
}

static int on_charge(void)
{
    extern int aikbd_using_usb(void);
    extern u32 usb_otg_online(u8 usb_id);
    u32 mode;

    /*
     * 这块板充电时 VSYS 并不升到 4.3V 以上，电芯电压本身也到不了，
     * 用电压判会一直当成没在充电。插上电脑或充电器才循环格子。
     */
    if (aikbd_using_usb()) {
        return 1;
    }
    mode = usb_otg_online(0);
    return (mode >= 3 && mode <= 6) ? 1 : 0;
}

static u8 cell_bars(void)
{
    u16 v = cell_cv();
    u8 p;

    if (v <= 330) {
        return 0;
    }
    if (v >= 420) {
        return 4;
    }
    p = (u8)(((u32)v - 330) * 100 / 90);
    if (p >= 75) {
        return 4;
    }
    if (p >= 50) {
        return 3;
    }
    if (p >= 25) {
        return 2;
    }
    if (p >= 5) {
        return 1;
    }
    return 0;
}

static u8 s_bat_disp = 0xff;
static u8 s_chg_i;

/* 每 500ms 走一拍。充电且未满时，从当前格数循环到 4 格。满了就停在 4。 */
int aikbd_bat_poll(void)
{
    u8 base = cell_bars();
    u8 next;

    if (on_charge() && base < 4) {
        u8 span = (u8)(5 - base);

        next = (u8)(base + (s_chg_i % span));
        s_chg_i++;
    } else {
        s_chg_i = 0;
        next = base;
    }
    if (next == s_bat_disp) {
        return 0;
    }
    s_bat_disp = next;
    return 1;
}

u8 aikbd_bat_bars(void)
{
    if (s_bat_disp == 0xff) {
        s_bat_disp = cell_bars();
    }
    return s_bat_disp;
}

u8 aikbd_bat_percent(void)
{
    u16 v = cell_cv();

    if (v <= 330) {
        return 0;
    }
    if (v >= 420) {
        return 100;
    }
    return (u8)(((u32)v - 330) * 100 / 90);
}

/* 一个条带一次写完，避免先擦黑再写字造成闪烁。无需 32 KB 帧缓存。 */
struct stamp {
    const struct ui_mask *mask;
    u16 ink;
    u8 x, y;
};

static u16 shade(u16 ink, u8 a)
{
    u16 r = (((ink >> 11) * a) + 7) / 15;
    u16 g = ((((ink >> 5) & 63) * a) + 7) / 15;
    u16 b = (((ink & 31) * a) + 7) / 15;
    return (u16)((r << 11) | (g << 5) | b);
}

static u16 mask_pixel(const struct ui_mask *mask, u16 pos, u16 ink)
{
    u8 b = mask->data[pos / 2];
    u8 a = (pos & 1) ? b & 15 : b >> 4;

    if (a == 15) return ink;
    return a ? shade(ink, a) : COL_BG;
}

/* 图块从左往右排列，坐标是屏幕绝对坐标。 */
static void strip(u8 x, u8 y, u8 w, u8 h, const struct stamp *items, u8 count)
{
    u8 row, i;

    lcd_window(x, y, w, h);
    cs_lvl(0);
    dc_lvl(1);
    for (row = y; row < y + h; ++row) {
        u8 col = x;

        for (i = 0; i < count; ++i) {
            const struct stamp *s = &items[i];
            const struct ui_mask *m = s->mask;
            u16 pos;

            if (row < s->y || row >= s->y + m->h) continue;
            while (col < s->x) {
                lcd_pix(COL_BG);
                ++col;
            }
            pos = (row - s->y) * m->w;
            while (col < s->x + m->w) {
                lcd_pix(mask_pixel(m, pos++, s->ink));
                ++col;
            }
        }
        while (col < x + w) {
            lcd_pix(COL_BG);
            ++col;
        }
    }
    cs_lvl(1);
}

static void draw_battery(u8 bars)
{
    u8 x, y;
    u16 ink = bars ? COL_LABEL : COL_LOW;

    lcd_window(98, 9, 22, 12);
    cs_lvl(0);
    dc_lvl(1);
    for (y = 0; y < 12; ++y) {
        for (x = 0; x < 22; ++x) {
            u16 pixel = mask_pixel(&mask_battery, y * 22 + x, ink);

            if (y >= 3 && y < 9 && x >= 3 && x < 3 + (bars * 14 + 2) / 4) {
                pixel = (x == 3 || x == 2 + (bars * 14 + 2) / 4) && (y == 3 || y == 8) ? shade(ink, 8) : ink;
            }
            lcd_pix(pixel);
        }
    }
    cs_lvl(1);
}

void aikbd_lcd_battery(u8 bars)
{
    draw_battery(bars > 4 ? 4 : bars);
}

void aikbd_lcd_link(u8 ch, u8 linked)
{
    struct stamp mark = { &mask_bt[ch < 3 ? ch : 0], linked ? COL_BT : COL_DIM, 8, 8 };

    if (linked == AI_LCD_USB) {
        mark.mask = &mask_usb;
        mark.ink = COL_LABEL;
    }
    strip(8, 8, 22, 14, &mark, 1);
}

enum { PAGE_CLEAR, PAGE_QUOTA, PAGE_WAVE, PAGE_ART };
static u8 s_page;
static u8 s_title = 0xff;

/* 128 行窗口上下各多出来的一行。屏掉电后显存是乱的，不涂黑会露在玻璃最底下。 */
static void lcd_clear_edge_rows(void)
{
    lcd_fill_gram_row((u16)(LCD_YOFF - 1));
    lcd_fill_gram_row((u16)(LCD_YOFF + LCD_H));
}

void aikbd_lcd_init(void)
{
    aikbd_rail_on();
    lcd_hw_init();
    s_page = PAGE_CLEAR;
    s_title = 0xff;
    draw_bg();
    lcd_clear_edge_rows();
}

static void blit565(u16 x, u16 y, u16 w, u16 h, const u8 *le)
{
    u32 n = (u32)w * h;
    u32 i = 0;

    if (!w || !h || !le) {
        return;
    }
    lcd_window(x, y, w, h);
    cs_lvl(0);
    dc_lvl(1);
    while (n--) {
        if ((i++ & 0x3ff) == 0) {
            clr_wdt();
        }
        spi_byte(le[1]);
        spi_byte(le[0]);
        le += 2;
    }
    cs_lvl(1);
}

void aikbd_lcd_off(void)
{
    /* 切断屏和 RGB 电源，外设电流到 0。信号脚在 rail_off 里先拉低。 */
    s_page = PAGE_CLEAR;
    aikbd_rail_off();
}

void aikbd_lcd_on(void)
{
    /* 掉过电，要重新复位和初始化，不能只发 Sleep Out。 */
    aikbd_rail_on();
    lcd_hw_init();
    s_page = PAGE_CLEAR;
    s_title = 0xff;
    draw_bg();
    /* 关机再开、休眠唤醒都走这里。画面窗口会重画，窗口外那一行要单独涂黑。 */
    lcd_clear_edge_rows();
}

static u8 quota_fresh;

void aikbd_lcd_fresh(u8 fresh)
{
    quota_fresh = fresh;
}

/* 固定字高、等宽数字。百分号与第一行对齐，过期时在百分号下加时钟。 */
static void draw_pct(u8 pct)
{
    struct stamp line[5];
    u8 count = 0;
    u8 digits = pct == 100 ? 3 : (pct >= 10 ? 2 : 1);
    u8 x = (128 - (digits * 28 + 21)) / 2;
    u16 accent = !quota_fresh ? COL_AMBER : (pct <= 10 ? COL_LOW : COL_GOLD);

    if (pct > 100) {
        line[count++] = (struct stamp){ &mask_dash, COL_DIM, 46, 50 };
    } else {
        u8 divisor = digits == 3 ? 100 : (digits == 2 ? 10 : 1);

        do {
            const struct ui_mask *digit = &mask_num[(pct / divisor) % 10];
            line[count++] = (struct stamp){ digit, COL_INK, x, 34 };
            x += 28;
            divisor /= 10;
        } while (divisor);
        line[count++] = (struct stamp){ &mask_percent, accent, x + 2, 36 };
        if (!quota_fresh) {
            line[count++] = (struct stamp){ &mask_clock, accent, x + 4, 57 };
        }
    }
    strip(8, 34, 112, 38, line, count);
}

static void draw_date(u8 pct, u16 year, u8 mon, u8 day)
{
    struct stamp line[11];
    u8 n = 0;

    if (pct > 100) {
        line[n++] = (struct stamp){ &mask_empty, COL_LABEL, (128 - mask_empty.w) / 2, 101 };
    } else if (year && mon >= 1 && mon <= 12 && day >= 1 && day <= 31) {
        const u8 digits[] = { (year / 1000) % 10, (year / 100) % 10, (year / 10) % 10,
                              year % 10, mon / 10, mon % 10, day / 10, day % 10 };
        u8 x = 36;
        u8 i;

        line[n++] = (struct stamp){ &mask_reset, COL_LABEL, 16, 100 };
        for (i = 0; i < 8; ++i) {
            if (i == 4 || i == 6) {
                line[n++] = (struct stamp){ &mask_date_sep, COL_DIM, x, 101 };
                x += 6;
            }
            line[n++] = (struct stamp){ &mask_date[digits[i]], COL_LABEL, x, 101 };
            x += 8;
        }
    } else {
        line[n++] = (struct stamp){ &mask_remaining, COL_LABEL, (128 - mask_remaining.w) / 2, 101 };
    }
    strip(12, 100, 104, 14, line, n);
}

/* 两端圆角做亚像素覆盖。间断轨道和时钟共同标记旧数据，0% 仍为空轨道。 */
static void draw_bar(u8 pct)
{
    static const u8 cap[3][3] = { { 0, 8, 14 }, { 8, 15, 15 }, { 14, 15, 15 } };
    u8 x, y;
    u8 fill = pct > 100 ? 0 : (pct * 108 + 50) / 100;
    u16 ink = !quota_fresh ? COL_AMBER : (pct <= 10 ? COL_LOW : COL_GOLD);

    lcd_window(10, 81, 108, 6);
    cs_lvl(0);
    dc_lvl(1);
    for (y = 0; y < 6; ++y) {
        for (x = 0; x < 108; ++x) {
            u8 edge = x < 54 ? x : 107 - x;
            u16 pixel = x < fill ? ink : COL_TRACK;

            if (fill >= 6 && x < fill && fill - x <= 3 && fill < 108 && quota_fresh) {
                u8 a = cap[y < 3 ? y : 5 - y][fill - x - 1];
                pixel = shade(ink, a) + shade(COL_TRACK, 15 - a);
            }

            if (!quota_fresh && pct <= 100 && x % 10 >= 8) {
                pixel = COL_BG;
            } else if (edge < 3) {
                pixel = shade(pixel, cap[y < 3 ? y : 5 - y][edge]);
            }
            lcd_pix(pixel);
        }
    }
    cs_lvl(1);
}

static void draw_quota(u8 pct, u16 year, u8 mon, u8 day)
{
    draw_pct(pct);
    draw_bar(pct);
    draw_date(pct, year, mon, day);
}

/* 从中间向外排 11 对固定声柱。每 4 个 10 ms 电平只生成当帧轮廓，不横向移动。 */
#define WAVE_PAIRS   11
#define WAVE_CENTER  63
#define WAVE_TIMEOUT 5
static const u16 wave_ink[WAVE_PAIRS] = {
    0xFF57, 0xF6D5, 0xF652, 0xEE10, 0xE5AF, 0xDD4E, 0xCD0D, 0xBCF0, 0xAC90, 0x9410, 0x7B6F
};
static u8 wave_height[WAVE_PAIRS];
static u8 wave_slice[4];  /* 0 无帧，1 静音，2 及以上随振幅增大 */
static u8 wave_count;
static u8 wave_live;
static u8 wave_missed;

static void wave_caption(u8 live)
{
    const struct ui_mask *label = live ? &mask_live : &mask_waiting;
    u8 x = (128 - 19 - label->w) / 2;
    struct stamp status[] = {
        { &mask_mic, live ? COL_LIVE : COL_DIM, x, 99 },
        { label, live ? COL_INK : COL_LABEL, x + 19, 101 }
    };

    wave_live = live;
    wave_missed = 0;
    strip(22, 99, 84, 16, status, 2);
}

static u8 wave_size(int range)
{
    /* 小于满量程约 0.2% 的波动留在基线上。软压缩保留轻声与重音的差异。 */
    if (range <= 128) return 1;
    return 2 + (range - 128) * 26 / (range + 4096);
}

static void wave_span(u8 x, u8 y0, u8 y1, u8 h, u16 ink)
{
    u8 y;
    u16 edge = shade(ink, 8);

    lcd_window(x, y0, 3, y1 - y0 + 1);
    cs_lvl(0);
    dc_lvl(1);
    for (y = y0; y <= y1; ++y) {
        u8 d = y < WAVE_CENTER ? WAVE_CENTER - y : y - WAVE_CENTER;
        u16 face = d > h ? COL_BG : ink;
        u16 side = d == h ? edge : face;

        lcd_pix(side);
        lcd_pix(face);
        lcd_pix(side);
    }
    cs_lvl(1);
}

static void wave_column(u8 x, u8 old, u8 h, u16 ink)
{
    u8 lo = old < h ? old : h;
    u8 hi = old > h ? old : h;

    if (lo <= 3) {
        wave_span(x, WAVE_CENTER - hi, WAVE_CENTER + hi, h, ink);
    } else {
        /* 只刷新柱子改变的两端，包括圆头抗锯齿。 */
        wave_span(x, WAVE_CENTER - hi, WAVE_CENTER - lo, h, ink);
        wave_span(x, WAVE_CENTER + lo, WAVE_CENTER + hi, h, ink);
    }
}

static void wave_pair(u8 i, u8 h)
{
    u8 old = wave_height[i];
    u16 ink;

    if (h == old) return;
    ink = h == 1 ? 0x52AB : wave_ink[i];
    wave_column(60 - i * 5, old, h, ink);
    wave_column(65 + i * 5, old, h, ink);
    wave_height[i] = h;
}

static void wave_open(void)
{
    u8 i;

    wave_count = 0;
    wave_caption(0);
    for (i = 0; i < WAVE_PAIRS; ++i) {
        wave_height[i] = 0;
        wave_pair(i, 1);
    }
}

void aikbd_lcd_wave_tick(int range)
{
    /* 中间跟随峰值，外侧取不同时片的强度。左右同高，发声立即响应，回落逐帧减半。 */
    static const u8 gain[WAVE_PAIRS] = { 100, 78, 52, 84, 60, 38, 57, 34, 40, 23, 12 };
    u8 peak = 0;
    u8 i;

    if (s_page != PAGE_WAVE) return;
    wave_slice[wave_count++] = range < 0 ? 0 : wave_size(range);
    if (wave_count < 4) return;
    wave_count = 0;
    for (i = 0; i < 4; ++i) {
        if (wave_slice[i] > peak) peak = wave_slice[i];
    }
    if (!peak) {
        if (!wave_live) return;
        if (++wave_missed >= WAVE_TIMEOUT) {
            wave_caption(0);
            for (i = 0; i < WAVE_PAIRS; ++i) wave_pair(i, 1);
            return;
        }
        peak = 1;
    } else {
        if (!wave_live) wave_caption(1);
        wave_missed = 0;
    }
    for (i = 0; i < WAVE_PAIRS; ++i) {
        u8 sample = wave_slice[i % 4];
        u8 level = (!i || !sample) ? peak : (peak + 2 * sample + 1) / 3;
        u8 h = 1 + ((level - 1) * gain[i] + 50) / 100;

        if (h < wave_height[i]) h += (wave_height[i] - h) / 2;
        wave_pair(i, h);
    }
}

void aikbd_lcd_status(u8 layer, u8 ch, u8 linked, u8 pct, u16 year, u8 mon, u8 day, u8 voice)
{
    u8 page;

    if (layer > 6) layer = 0;
    page = voice ? PAGE_WAVE : (layer < 3 ? PAGE_QUOTA : PAGE_ART);
    if (s_title != layer) {
        const struct ui_mask *name = &mask_layer[layer];
        struct stamp title = { name, COL_INK, (128 - name->w) / 2, 8 };

        strip(32, 8, 64, 14, &title, 1);
        s_title = layer;
    }
    aikbd_lcd_link(ch, linked);
    aikbd_lcd_battery(aikbd_bat_bars());
    if (page == PAGE_ART) {
        const u8 *live = aikbd_image_cached(layer);

        if (live) {
            blit565(0, 33, 128, 95, live);
        } else {
            lcd_fill(0, 33, 128, 95, COL_BG);
        }
    } else if (page != s_page) {
        if (s_page != PAGE_CLEAR) lcd_fill(0, 33, 128, 95, COL_BG);
        if (voice) wave_open();
    }
    s_page = page;
    if (page == PAGE_QUOTA) draw_quota(pct, year, mon, day);
}
