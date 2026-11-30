# LUMO Band v2 (nRF52840, Zephyr/nRF Connect SDK). Not built in CI: needs NCS toolchain + board.
cmake_minimum_required(VERSION 3.20.0)
find_package(Zephyr REQUIRED HINTS $ENV{ZEPHYR_BASE})
project(lumo_band_v2_nrf52840)

target_sources(app PRIVATE
    src/main_nrf52840.c
    ../src/lumo_band_proto.c
)
target_include_directories(app PRIVATE ../include)
