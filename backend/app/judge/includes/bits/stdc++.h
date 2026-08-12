// bits/stdc++.h —— GCC 聚合头文件的兼容 shim。
//
// 背景：`#include <bits/stdc++.h>` 是算法教学中最常用的写法，但它是 GCC libstdc++
// 自带的扩展头，clang + libc++（例如手机 Termux 的默认工具链）并不提供它，
// 导致学生题解在手机端判题时报 "fatal error: 'bits/stdc++.h' file not found"。
//
// 本文件用 `-I` 指入判题编译命令，内容与 GCC libstdc++ 的 bits/stdc++.h（C++11 全集）
// 保持一致，使 g++ 与 clang/libc++ 两个环境下 `#include <bits/stdc++.h>` 行为一致。
// 桌面 g++ 有原生版本时本 shim 也会被优先命中（-I 在前），效果相同。

#ifndef _JUDGE_BITS_STDCPP_H_SHIM
#define _JUDGE_BITS_STDCPP_H_SHIM

#include <algorithm>
#include <array>
#include <atomic>
#include <bitset>
#include <cassert>
#include <cctype>
#include <cerrno>
#include <cfenv>
#include <cfloat>
#include <chrono>
#include <cinttypes>
#include <ciso646>
#include <climits>
#include <clocale>
#include <cmath>
#include <complex>
#include <condition_variable>
#include <csetjmp>
#include <csignal>
#include <cstdarg>
#include <cstddef>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <ctime>
#include <cwchar>
#include <cwctype>
#include <deque>
#include <exception>
#include <forward_list>
#include <fstream>
#include <functional>
#include <future>
#include <initializer_list>
#include <iomanip>
#include <ios>
#include <iosfwd>
#include <iostream>
#include <istream>
#include <iterator>
#include <limits>
#include <list>
#include <locale>
#include <map>
#include <memory>
#include <mutex>
#include <new>
#include <numeric>
#include <ostream>
#include <queue>
#include <random>
#include <ratio>
#include <regex>
#include <scoped_allocator>
#include <set>
#include <sstream>
#include <stack>
#include <stdexcept>
#include <streambuf>
#include <string>
#include <system_error>
#include <thread>
#include <tuple>
#include <typeindex>
#include <typeinfo>
#include <type_traits>
#include <unordered_map>
#include <unordered_set>
#include <utility>
#include <valarray>
#include <vector>

#endif // _JUDGE_BITS_STDCPP_H_SHIM
