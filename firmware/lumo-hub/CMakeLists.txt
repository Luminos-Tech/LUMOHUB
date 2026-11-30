cmake_minimum_required(VERSION 3.16)
set(PROJECT_VER "2.1.0-phase3.1")

include($ENV{IDF_PATH}/tools/cmake/project.cmake)
project(Lumo-LuminosTech)

littlefs_create_partition_image(storage littlefs FLASH_IN_PROJECT)
