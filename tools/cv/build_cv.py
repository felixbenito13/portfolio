"""Builds assets/Felix_Benito_Design_Lead_CV.pdf from cv_content.py. Run: python3 tools/cv/build_cv.py"""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, here)
import cv_engine, cv_content
out = os.path.join(here, '..', '..', 'assets', 'Felix_Benito_Design_Lead_CV.pdf')
print('pages', cv_engine.build(out, cv_content.content(True)))
